"""Firestore persistence (STORE_BACKEND=firestore): learners and story history survive
restarts and scale-to-zero on Cloud Run, and any instance can serve any request.

  {prefix}learners/{learner_id}                 the learner (profile, units, level, sessions)
  {prefix}learners/{learner_id}/events/{auto}   story / image / reading / close events
  {prefix}accounts/{google_sub}                 Google sign-in -> family
  {prefix}stories/{story_id}                    an open story: text, picture, readings,
                                                questions, result once closed (expire_at: TTL)

Same interfaces as the file backend (athena/store.py, athena/history.py). Firestore is the
source of truth; the in-memory learner and story dicts are a cache. A read checks the
document (at most once a second each) and takes it when another instance wrote it since:
the object is updated in place, so code already holding it sees the new data. With session
affinity most reads find nothing new. Every save writes the changed learners through.
A learner is saved only over the version this instance read (update_time precondition); if
another instance saved since, the two are merged (merge3) and saved again. A story is
written whole once, then field by field: readings appended (ArrayUnion), question taps
merged, the picture and the close set once (claim_close: one close per story anywhere).
Story fields only move forward, so a refresh merges and never undoes a pending change.
Deleting a learner deletes their events too. No audio is ever stored.
"""

import json
import logging
import re
import threading
import time
from datetime import datetime, timedelta, timezone

from athena import family as families
from athena.history import History, fold
from athena.store import (Learner, MemoryStore, Story, learner_from_dict, learner_to_dict, story_from_dict,
                          story_to_dict)

log = logging.getLogger("athena")

FRESH_S = 1.0  # a learner / story read from Firestore this recently is trusted from memory
STORY_TTL = timedelta(days=7)  # open stories matter for a day; Firestore TTL drops them after this
_STORY_ID = re.compile(r"^[0-9a-f]{12}$")  # store.add_story; anything else is not looked up
# put_story(fields=...) -> document fields written
_STORY_UPDATE = {
    "image": ("image_status", "image_id", "image_latency_ms"),
    "readings": ("readings",),
    "questions": ("questions",),
    "changes": ("changes", "open"),
}


def _client():
    from google.cloud import firestore

    from athena.config import settings

    return firestore.Client(project=settings().google_cloud_project or None)


def _eq(field: str, value):
    from google.cloud.firestore_v1.base_query import FieldFilter

    return FieldFilter(field, "==", value)


# Firestore forbids an array directly inside an array ("invalid nested entity"); our data has
# some ([[unit, before, after]] changes, [[word, unit, reason]] violations). Encoded at this
# boundary only: an inner list becomes {"_list": [...]}, decoded on the way back.
_LIST = "_list"


def _enc(x, in_list: bool = False):
    if isinstance(x, dict):
        return {k: _enc(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        inner = [_enc(v, in_list=True) for v in x]
        return {_LIST: inner} if in_list else inner
    return x


def _dec(x):
    if isinstance(x, dict):
        if set(x) == {_LIST}:
            return [_dec(v) for v in x[_LIST]]
        return {k: _dec(v) for k, v in x.items()}
    if isinstance(x, list):
        return [_dec(v) for v in x]
    return x


def _key_of(d: dict) -> str:
    return json.dumps(_enc(d), sort_keys=True, ensure_ascii=False)


def _key(learner: Learner) -> str:
    """What save() compares to decide whether a learner changed."""
    return _key_of(learner_to_dict(learner))


_MISSING = object()


def merge3(base, ours, theirs, path: str = "", clashes: list[str] | None = None):
    """Three-way merge of plain data: what both instances started from, ours, theirs.
    Only one side changed a value: take that side. Both appended to a list: theirs, then ours.
    Both changed the same value differently: ours, and the path goes into `clashes`."""
    if ours == base:
        return theirs
    if theirs == base or theirs == ours:
        return ours
    if isinstance(ours, dict) and isinstance(theirs, dict):
        b = base if isinstance(base, dict) else {}
        out = {}
        for k in dict.fromkeys([*theirs, *ours]):
            v = merge3(b.get(k, _MISSING), ours.get(k, _MISSING), theirs.get(k, _MISSING), f"{path}.{k}", clashes)
            if v is not _MISSING:
                out[k] = v
        return out
    if (isinstance(ours, list) and isinstance(theirs, list) and isinstance(base, list)
            and ours[:len(base)] == base and theirs[:len(base)] == base):
        return theirs + ours[len(base):]
    if clashes is not None:
        clashes.append(path.lstrip("."))
    return ours


MAX_MERGES = 3  # a save that keeps losing the race this often gives up (logged)


def _merge_tries(local: list[str], fresh: list[str]) -> list[str]:
    if local[:len(fresh)] == fresh:
        return local  # this instance is ahead (or the same)
    if fresh[:len(local)] == local:
        return fresh
    return fresh + [t for t in local if t not in fresh]


def _merge_story(current: Story, fresh: Story) -> None:
    """Story fields only move forward (readings and question taps are added, the picture
    arrives, the story closes once), so a refresh keeps the furthest of both. It never undoes
    something this instance has and has not finished writing."""
    current.readings = fresh.readings + [r for r in current.readings if r not in fresh.readings]
    if current.changes is None:
        current.changes = fresh.changes
    if current.image_status == "pending":
        current.image_status, current.image_id, current.image_latency_ms = (
            fresh.image_status, fresh.image_id, fresh.image_latency_ms)
    if fresh.questions is None:
        return
    mine = current.questions
    if mine is None or not mine.done() or mine.cancelled() or mine.exception() is not None:
        current.questions = fresh.questions  # the saved questions are the ones everyone asks
        return
    ours, theirs = mine.result(), fresh.questions.result()
    if [q.question for q in ours] != [q.question for q in theirs]:
        current.questions = fresh.questions
        return
    for q, t in zip(ours, theirs):  # in place: a request may be holding these
        q.tries = _merge_tries(q.tries, t.tries)


class FirestoreHistory(History):
    def __init__(self, db, prefix: str = "") -> None:
        super().__init__(None)
        self.db = db
        self.col = f"{prefix}learners"

    def _events_ref(self, learner_id: str):
        return self.db.collection(self.col).document(learner_id).collection("events")

    def append(self, learner_id: str, event: dict) -> None:
        try:
            self._events_ref(learner_id).add(_enc({**event, "ts": time.time()}))
        except Exception:  # noqa: BLE001 - history is for review; never break the child's flow
            log.exception("history write failed")

    def append_many(self, learner_id: str, events: list[dict]) -> None:
        """One batched write (Firestore: up to 500 per batch); ts keeps the given order."""
        try:
            base = time.time()
            for start in range(0, len(events), 400):
                batch = self.db.batch()
                for i, e in enumerate(events[start:start + 400], start):
                    batch.set(self._events_ref(learner_id).document(), _enc({**e, "ts": base + i * 1e-3}))
                batch.commit()
        except Exception:  # noqa: BLE001 - sample history is optional
            log.exception("history batch write failed")

    def _events(self, learner_id: str) -> list[dict]:
        docs = self._events_ref(learner_id).order_by("ts").stream()
        return [_dec(d.to_dict()) for d in docs]

    def round_events(self, learner_id: str, round_id: str) -> list[dict]:
        """Only this round's events (a small query, not the whole history). Sorted here:
        a filter plus order_by would need a composite index."""
        docs = self._events_ref(learner_id).where(filter=_eq("story_id", round_id)).stream()
        return sorted((_dec(d.to_dict()) for d in docs), key=lambda e: e.get("ts", 0))

    def delete(self, learner_id: str) -> None:
        for d in self._events_ref(learner_id).stream():
            d.reference.delete()


class FirestoreStore(MemoryStore):
    def __init__(self, db, prefix: str = "") -> None:
        super().__init__(None, FirestoreHistory(db, prefix))
        self.db = db
        self.col = f"{prefix}learners"
        self.accounts_col = f"{prefix}accounts"  # Google sign-in: sub -> family
        self.stories_col = f"{prefix}stories"
        self.rounds_col = f"{prefix}rounds"  # maths problems whose first try has counted (claim_first_try)
        self._write_lock = threading.Lock()
        self._written: dict[str, str] = {}  # learner id -> JSON last written or read (skip unchanged)
        self._seen: dict[str, object] = {}  # learner id -> Firestore update_time of the copy in memory
        self._story_seen: dict[str, object] = {}  # story id -> same, for stories
        # learner id / ("family", fid) / ("story", sid) -> monotonic time of the last read
        self._checked: dict[object, float] = {}

    # --- reading through to Firestore ---

    def _fresh(self, key) -> bool:
        return time.monotonic() - self._checked.get(key, -FRESH_S) < FRESH_S

    def _apply(self, learner_id: str, snap) -> None:
        """Bring the memory copy in line with a document snapshot (new, changed or deleted)."""
        with self._lock:
            if not snap.exists:
                if learner_id in self._seen:  # deleted elsewhere (a learner not saved yet has no _seen)
                    self.learners.pop(learner_id, None)
                    self._seen.pop(learner_id, None)
                    self._written.pop(learner_id, None)
                return
            seen = self._seen.get(learner_id)
            if seen is not None and snap.update_time <= seen:
                return  # nothing newer than what this instance has
            fresh = learner_from_dict(_dec(snap.to_dict()))
            current = self.learners.get(learner_id)
            if current is None:
                self.learners[learner_id] = fresh
            else:
                current.__dict__.update(fresh.__dict__)  # in place: holders of the object see it
            self._seen[learner_id] = snap.update_time
            self._written[learner_id] = _key(fresh)

    def _refresh(self, learner_id: str, force: bool = False) -> None:
        if not force and self._fresh(learner_id):
            return
        try:
            snap = self.db.collection(self.col).document(learner_id).get()
        except Exception:  # noqa: BLE001 - Firestore unreachable: serve the memory copy
            log.exception("learner read failed: %s", learner_id)
            return
        self._checked[learner_id] = time.monotonic()
        self._apply(learner_id, snap)

    def _refresh_family(self, fid: str) -> None:
        if self._fresh(("family", fid)):
            return
        try:
            snaps = list(self.db.collection(self.col).where(filter=_eq("family", fid)).stream())
        except Exception:  # noqa: BLE001
            log.exception("family read failed")
            return
        now = time.monotonic()
        self._checked[("family", fid)] = now
        for s in snaps:
            self._checked[s.id] = now
            self._apply(s.id, s)
        found = {s.id for s in snaps}
        for x in [x for x in self.learners.values() if x.family == fid and x.id not in found]:
            self._refresh(x.id, force=True)  # deleted, or moved to another family, elsewhere

    def get_learner(self, learner_id: str) -> Learner | None:
        self._refresh(learner_id)
        return super().get_learner(learner_id)

    def list_learners(self) -> list[Learner]:
        if (fam := families.current.get()) is not None:
            self._refresh_family(fam)
        return super().list_learners()

    def family_learners(self, fid: str) -> list[Learner]:
        self._refresh_family(fid)
        return super().family_learners(fid)

    def get_account(self, sub: str) -> dict | None:
        try:
            snap = self.db.collection(self.accounts_col).document(sub).get()
        except Exception:  # noqa: BLE001
            log.exception("account read failed")
            return super().get_account(sub)
        with self._lock:
            if not snap.exists:
                self.accounts.pop(sub, None)
                return None
            self.accounts[sub] = snap.to_dict()
            return self.accounts[sub]

    def account_for_family(self, fid: str) -> dict | None:
        try:
            snaps = list(self.db.collection(self.accounts_col).where(filter=_eq("family", fid)).limit(1).stream())
        except Exception:  # noqa: BLE001
            log.exception("account read failed")
            return super().account_for_family(fid)
        if not snaps:
            return None
        with self._lock:
            self.accounts[snaps[0].id] = snaps[0].to_dict()
            return self.accounts[snaps[0].id]

    def move_family(self, src: str, dst: str) -> None:
        self._refresh_family(src)
        super().move_family(src, dst)

    # --- stories ---

    def _story_ref(self, story_id: str):
        return self.db.collection(self.stories_col).document(story_id)

    def _apply_story(self, snap) -> None:
        if not snap.exists:
            return  # expired or never saved: whatever memory has stays
        seen = self._story_seen.get(snap.id)
        if seen is not None and snap.update_time <= seen:
            return
        try:
            fresh = story_from_dict(_dec(snap.to_dict()))
        except Exception:  # noqa: BLE001 - an unreadable story is a 404, not a 500
            log.exception("story %s unreadable", snap.id)
            return
        with self._lock:
            current = self.stories.get(snap.id)
            if current is None:
                self.stories[snap.id] = fresh
            else:
                _merge_story(current, fresh)
            self._story_seen[snap.id] = snap.update_time

    def _refresh_story(self, story_id: str, force: bool = False) -> None:
        if not _STORY_ID.match(story_id) or (not force and self._fresh(("story", story_id))):
            return
        try:
            snap = self._story_ref(story_id).get()
        except Exception:  # noqa: BLE001
            log.exception("story read failed: %s", story_id)
            return
        self._checked[("story", story_id)] = time.monotonic()
        self._apply_story(snap)

    def get_story(self, story_id: str) -> Story | None:
        self._refresh_story(story_id)
        return super().get_story(story_id)

    def put_story(self, story: Story, fields: tuple[str, ...] = ()) -> None:
        """Whole story when it is new; afterwards only the fields that changed (see the module doc).
        Our own partial writes are not recorded as seen: the next read takes the merged document."""
        doc = _enc(story_to_dict(story))
        try:
            if not fields:
                doc["expire_at"] = datetime.now(timezone.utc) + STORY_TTL
                result = self._story_ref(story.id).set(doc)
                self._story_seen[story.id] = result.update_time
                self._checked[("story", story.id)] = time.monotonic()
                return
            for f in fields:
                if f == "questions":
                    self._write_questions(story)
                    continue
                names = [n for n in _STORY_UPDATE[f] if n in doc]
                if f == "readings":  # appended, not replaced: two readings at once both stay
                    from google.cloud.firestore_v1 import ArrayUnion

                    update = {"readings": ArrayUnion(doc["readings"])}
                else:
                    update = {n: doc[n] for n in names}
                if f == "changes":
                    update["closing"] = False
                if update:
                    self._story_ref(story.id).update(update)
        except Exception:  # noqa: BLE001 - this instance still has it; never break the child's flow
            log.exception("story write failed: %s %s", story.id, fields)

    def _write_questions(self, story: Story) -> None:
        """Questions and taps: read, merge (taps from every instance), write only over that read."""
        from google.api_core.exceptions import FailedPrecondition

        ref = self._story_ref(story.id)
        for _ in range(MAX_MERGES + 1):
            snap = ref.get()
            if snap.exists:
                self._apply_story(snap)
            doc = _enc(story_to_dict(story))
            if "questions" not in doc:
                return
            option = self.db.write_option(last_update_time=snap.update_time) if snap.exists else None
            try:
                ref.update({"questions": doc["questions"]}, option=option)
                return
            except FailedPrecondition:
                continue
        log.error("story %s: questions lost the race %d times", story.id, MAX_MERGES + 1)

    def claim_close(self, story: Story) -> bool:
        """Only one "done" per story counts, whichever instance it reaches: marks the document
        closing, over the version just read, so a second close on another instance sees it."""
        from google.api_core.exceptions import FailedPrecondition

        if not super().claim_close(story):
            return False
        ref = self._story_ref(story.id)
        try:
            for _ in range(MAX_MERGES + 1):
                snap = ref.get()
                if not snap.exists:
                    return True  # never saved (Firestore was down): this instance decides
                d = snap.to_dict()
                if not d.get("open", True) or d.get("closing"):
                    self._apply_story(snap)
                    super().release_close(story)
                    return False
                try:
                    ref.update({"closing": True}, option=self.db.write_option(last_update_time=snap.update_time))
                    return True
                except FailedPrecondition:
                    continue
        except Exception:  # noqa: BLE001 - Firestore down: don't block the child; memory still guards this instance
            log.exception("close claim failed: %s", story.id)
            return True
        super().release_close(story)
        return False

    def claim_first_try(self, round_id: str) -> bool:
        """Once per problem on any instance: Firestore's create() fails if the document exists,
        so of two first answers at the same moment only one moves the maths level."""
        from google.api_core.exceptions import Conflict

        if not super().claim_first_try(round_id):
            return False
        try:
            self.db.collection(self.rounds_col).document(round_id).create(
                {"at": time.time(), "expire_at": datetime.now(timezone.utc) + STORY_TTL})
            return True
        except Conflict:  # AlreadyExists: another instance counted it
            return False
        except Exception:  # noqa: BLE001 - Firestore down: this instance's memory decides
            log.exception("first-try claim failed: %s", round_id)
            return True

    def release_close(self, story: Story) -> None:
        super().release_close(story)
        try:
            self._story_ref(story.id).update({"closing": False})
        except Exception:  # noqa: BLE001
            log.exception("close release failed: %s", story.id)

    def open_stories(self, learner_id: str) -> list[Story]:
        try:
            snaps = list(self.db.collection(self.stories_col)
                         .where(filter=_eq("learner_id", learner_id)).where(filter=_eq("open", True)).stream())
        except Exception:  # noqa: BLE001
            log.exception("open stories read failed")
            return super().open_stories(learner_id)
        now = time.monotonic()
        for s in snaps:
            self._checked[("story", s.id)] = now
            self._apply_story(s)
        found = {s.id for s in snaps}
        for s in super().open_stories(learner_id):
            if s.id not in found:
                self._refresh_story(s.id, force=True)  # closed on another instance?
        return super().open_stories(learner_id)

    # --- writing ---

    def put_account(self, sub: str, data: dict) -> None:
        with self._lock:
            self.accounts[sub] = data
        self.db.collection(self.accounts_col).document(sub).set(data)

    def load(self) -> bool:
        """At startup, only what _seed and adopt_unassigned look at: the demo templates and any
        learner from before families. Every other learner and account is read on demand, so a
        cold start does not grow with every family that ever tried the demo.
        True if the database has any learner at all."""
        col = self.db.collection(self.col)
        docs = [*col.where(filter=_eq("family", families.DEMO)).stream(), *col.where(filter=_eq("family", "")).stream()]
        now = time.monotonic()
        with self._lock:
            self.accounts = {}
            self.learners = {d.id: learner_from_dict(_dec(d.to_dict())) for d in docs}
            self._written = {lid: _key(x) for lid, x in self.learners.items()}
            self._seen = {d.id: d.update_time for d in docs}
            self._checked = {d.id: now for d in docs}
        return bool(docs) or bool(list(col.limit(1).stream()))

    def _pruned(self, story_ids: list[str]) -> None:
        for sid in story_ids:
            self._story_seen.pop(sid, None)
            self._checked.pop(("story", sid), None)
        cutoff = time.monotonic() - 3600  # read checks older than an hour are long stale anyway
        for k in [k for k, t in list(self._checked.items()) if t < cutoff]:
            self._checked.pop(k, None)

    def save(self) -> None:
        """Write through the learners that changed since the last write (one or two per request).
        Many families share the store: rewriting every learner on each answer would not scale."""
        with self._lock:
            payload = {lid: learner_to_dict(x) for lid, x in self.learners.items()}
        with self._write_lock:
            for lid, ours in payload.items():
                if self._written.get(lid) != _key_of(ours):
                    try:
                        self._write_learner(lid, ours)
                    except Exception:  # noqa: BLE001 - still unwritten: the next save tries again
                        log.exception("learner save failed: %s", lid)

    def _write_learner(self, lid: str, ours: dict) -> None:
        """Only over the version this instance read (Firestore checks update_time). If another
        instance saved since, read theirs, merge (merge3) and try again: nothing is lost."""
        from google.api_core.exceptions import FailedPrecondition, NotFound

        ours = _dec(json.loads(_key_of(ours)))  # as Firestore gives it back (tuples are lists), so merges compare equal
        ref = self.db.collection(self.col).document(lid)
        seen = self._seen.get(lid)
        if seen is None:  # new here: nobody else has it
            result = ref.set(_enc(ours))
            self._written[lid], self._seen[lid] = _key_of(ours), result.update_time
            return
        base = _dec(json.loads(self._written[lid])) if lid in self._written else ours
        merged = False
        for _ in range(MAX_MERGES + 1):
            try:
                result = ref.update(_enc(ours), option=self.db.write_option(last_update_time=seen))
                break
            except (FailedPrecondition, NotFound):  # saved (or deleted) elsewhere since we read it
                snap = ref.get()
                if not snap.exists:
                    log.warning("learner %s deleted on another instance; change dropped", lid)
                    with self._lock:
                        self.learners.pop(lid, None)
                    self._seen.pop(lid, None)
                    self._written.pop(lid, None)
                    return
                theirs, clashes = _dec(snap.to_dict()), []
                ours = merge3(base, ours, theirs, clashes=clashes)
                if clashes:
                    log.warning("learner %s changed on two instances at once; kept this one's %s", lid, clashes)
                base, seen, merged = theirs, snap.update_time, True
        else:
            log.error("learner %s: save lost the race %d times; this change is not saved", lid, MAX_MERGES + 1)
            return
        if merged:  # the request's object now holds both instances' changes
            with self._lock:
                if (current := self.learners.get(lid)) is not None:
                    current.__dict__.update(learner_from_dict(ours).__dict__)
        self._written[lid], self._seen[lid] = _key_of(ours), result.update_time

    def delete_learner(self, learner_id: str) -> bool:
        if self.get_learner(learner_id) is None:  # unknown, or another family's child
            return False
        with self._lock:
            gone = self.learners.pop(learner_id, None) is not None
            self.stories = {k: v for k, v in self.stories.items() if v.learner_id != learner_id}
        if gone:
            self.history.delete(learner_id)  # events first, then the learner document
            for s in self.db.collection(self.stories_col).where(filter=_eq("learner_id", learner_id)).stream():
                self._story_ref(s.id).delete()
            self.db.collection(self.col).document(learner_id).delete()
            self._written.pop(learner_id, None)
            self._seen.pop(learner_id, None)
        return gone


def open_firestore_store(prefix: str = "") -> FirestoreStore:
    st = FirestoreStore(_client(), prefix)
    st.load()
    return st


__all__ = ["FirestoreHistory", "FirestoreStore", "fold", "open_firestore_store"]

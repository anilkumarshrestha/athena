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
Last writer wins if two instances change the same child within the same moment. A story
is written whole once, then field by field (picture, readings, questions, close), so a
late picture on one instance never undoes a reading made on another.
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


def _key(learner: Learner) -> str:
    """What save() compares to decide whether a learner changed."""
    return json.dumps(_enc(learner_to_dict(learner)), sort_keys=True, ensure_ascii=False)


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
                questions = current.questions  # still being written here: keep the Future
                current.__dict__.update(fresh.__dict__)
                if current.questions is None:
                    current.questions = questions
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
            names = [n for f in fields for n in _STORY_UPDATE[f] if n in doc]
            if names:
                self._story_ref(story.id).update({n: doc[n] for n in names})
        except Exception:  # noqa: BLE001 - this instance still has it; never break the child's flow
            log.exception("story write failed: %s %s", story.id, fields)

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
        """Warm the cache at startup (also what _seed and adopt_unassigned look at)."""
        self.accounts = {d.id: d.to_dict() for d in self.db.collection(self.accounts_col).stream()}
        docs = list(self.db.collection(self.col).stream())
        now = time.monotonic()
        with self._lock:
            self.learners = {d.id: learner_from_dict(_dec(d.to_dict())) for d in docs}
            self._written = {lid: _key(x) for lid, x in self.learners.items()}
            self._seen = {d.id: d.update_time for d in docs}
            self._checked = {d.id: now for d in docs}
        return bool(docs)

    def save(self) -> None:
        """Write through the learners that changed since the last write (batched, atomic).
        Many families share the store: rewriting every learner on each answer would not scale."""
        with self._lock:
            payload = {lid: _enc(learner_to_dict(x)) for lid, x in self.learners.items()}
        with self._write_lock:
            changed = {}
            for lid, data in payload.items():
                key = json.dumps(data, sort_keys=True, ensure_ascii=False)
                if self._written.get(lid) != key:
                    changed[lid] = (data, key)
            for start in range(0, len(changed), 400):  # Firestore: at most 500 writes per batch
                batch = self.db.batch()
                chunk = list(changed.items())[start:start + 400]
                for lid, (data, _) in chunk:
                    batch.set(self.db.collection(self.col).document(lid), data)
                results = batch.commit() or []
                for i, (lid, (_, key)) in enumerate(chunk):
                    self._written[lid] = key
                    if i < len(results):  # our own write: not "newer" on the next read
                        self._seen[lid] = results[i].update_time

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

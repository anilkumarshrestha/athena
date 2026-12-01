"""The Firestore store against an in-memory fake: the code path Cloud Run uses (local runs use files)."""

import itertools
import uuid

import pytest

from athena import family
from athena import firestore_store
from athena.firestore_store import FirestoreStore
from athena.store import new_learner


def _check(x, in_list=False):
    """Real Firestore: "Property array contains an invalid nested entity" for a list in a list."""
    if isinstance(x, dict):
        for v in x.values():
            _check(v)
    elif isinstance(x, (list, tuple)):
        assert not in_list, "Firestore rejects an array directly inside an array"
        for v in x:
            _check(v, in_list=True)


class _Result:
    def __init__(self, update_time):
        self.update_time = update_time


class _Doc:
    def __init__(self, db, path):
        self.db, self.path = db, path

    @property
    def id(self):
        return self.path.rsplit("/", 1)[1]

    def set(self, data):
        _check(data)
        self.db.data[self.path] = data
        self.db.times[self.path] = next(self.db.clock)
        return _Result(self.db.times[self.path])

    def update(self, fields, option=None):
        from google.api_core.exceptions import FailedPrecondition, NotFound
        from google.cloud.firestore_v1 import ArrayUnion

        if self.path not in self.db.data:
            raise NotFound(f"No document to update: {self.path}")
        if option is not None and self.db.times[self.path] != option.last_update_time:
            raise FailedPrecondition("the stored version has another update_time")
        doc = dict(self.db.data[self.path])
        for k, v in fields.items():
            if isinstance(v, ArrayUnion):  # append what is not there yet
                have = list(doc.get(k) or [])
                doc[k] = have + [x for x in v.values if x not in have]
            else:
                doc[k] = v
        return self.set(doc)

    def create(self, data):
        from google.api_core.exceptions import AlreadyExists

        if self.path in self.db.data:
            raise AlreadyExists(f"Document already exists: {self.path}")
        return self.set(data)

    def get(self):
        self.db.reads += 1
        return _Snap(self.path, self.db.data.get(self.path), self.db.times.get(self.path))

    def delete(self):
        self.db.data.pop(self.path, None)
        self.db.times.pop(self.path, None)

    def collection(self, name):
        return _Col(self.db, f"{self.path}/{name}")


class _Snap:
    def __init__(self, path, data, update_time=None):
        self.id, self._data, self.update_time = path.rsplit("/", 1)[1], data, update_time
        self.exists = data is not None

    def to_dict(self):
        return dict(self._data) if self._data is not None else None


class _Col:
    def __init__(self, db, path, filters=(), cap=None):
        self.db, self.path, self.filters, self.cap = db, path, filters, cap

    def document(self, doc_id=None):
        return _Doc(self.db, f"{self.path}/{doc_id or uuid.uuid4().hex}")

    def where(self, filter):  # noqa: A002 - the real keyword
        return _Col(self.db, self.path, (*self.filters, filter), self.cap)

    def limit(self, n):
        return _Col(self.db, self.path, self.filters, n)

    def stream(self):
        out = [_Snap(k, v, self.db.times.get(k)) for k, v in self.db.data.items()
               if k.rsplit("/", 1)[0] == self.path
               and all(v.get(f.field_path) == f.value for f in self.filters)]
        return out[: self.cap] if self.cap is not None else out

    def add(self, data):
        _check(data)
        self.db.data[f"{self.path}/{len(self.db.data)}"] = data

    def order_by(self, *_a, **_k):
        return self


class _Batch:
    def __init__(self):
        self.ops = []

    def set(self, doc, data):
        self.ops.append((doc, data))

    def commit(self):
        return [doc.set(data) for doc, data in self.ops]


class FakeDB:
    def __init__(self):
        self.data: dict[str, dict] = {}
        self.times: dict[str, int] = {}  # path -> update_time (a counter: later writes compare greater)
        self.clock = itertools.count(1)
        self.reads = 0

    def collection(self, name):
        return _Col(self, name)

    def batch(self):
        return _Batch()

    @staticmethod
    def write_option(last_update_time):
        return type("LastUpdateOption", (), {"last_update_time": last_update_time})()


def test_firestore_store_loads_saves_and_keeps_accounts():
    db = FakeDB()
    st = FirestoreStore(db, "t_")
    assert st.load() is False  # empty database: no crash (the Cloud Run startup path)
    learner = new_learner("सीता", "Sita", {"favorite_animal": "cat"}, "beginner")
    learner.family = family.new_id()
    st.put_learner(learner)
    st.put_account("google-sub-1", {"family": learner.family, "email": "p@example.com"})
    assert f"t_learners/{learner.id}" in db.data and "t_accounts/google-sub-1" in db.data
    writes = len(db.data)
    st.save()  # nothing changed: nothing rewritten
    assert len(db.data) == writes

    again = FirestoreStore(db, "t_")  # a restart
    assert again.load() is True
    assert again.get_learner(learner.id).name["en"] == "Sita"
    assert again.get_account("google-sub-1")["family"] == learner.family


def test_sample_week_round_trips_through_strict_firestore():
    """Sessions ([[unit, before, after]] changes) and history events survive Firestore's rules."""
    from athena.demo import sample_week
    from athena.store import store as app_store

    db = FakeDB()
    st = FirestoreStore(db, "t_")
    st.load()
    learner = new_learner("सीता", "Sita", {}, "beginner")
    learner.units = app_store.learners["sita"].units
    learner.family = family.new_id()
    sessions, events, _ = sample_week(learner)
    learner.sessions = sessions
    st.put_learner(learner)  # would raise on a nested array
    st.history.append_many(learner.id, events)
    again = FirestoreStore(db, "t_")
    again.load()
    back = again.get_learner(learner.id)
    assert back.sessions == sessions  # decoded exactly
    assert any(s["changes"] for s in back.sessions) and isinstance(back.sessions[0]["changes"], list)
    assert len(again.history.stories(learner.id)) >= 4


# --- two instances on one database (MAX_INSTANCES > 1) ---


@pytest.fixture
def two(monkeypatch):
    """Instances A and B, both started before anything was written; no read caching."""
    monkeypatch.setattr(firestore_store, "FRESH_S", 0.0)
    db = FakeDB()
    a, b = FirestoreStore(db, "t_"), FirestoreStore(db, "t_")
    a.load()
    b.load()
    return db, a, b


def _child(fid: str, name: str = "Sita"):
    x = new_learner("सीता", name, {"favorite_animal": "cat"}, "beginner")
    x.family = fid
    return x


def test_learner_created_on_one_instance_is_found_on_another(two):
    _, a, b = two
    x = _child(family.new_id())
    a.put_learner(x)
    got = b.get_learner(x.id)
    assert got is not None and got.name["en"] == "Sita"


def test_change_on_one_instance_updates_the_other_in_place(two):
    _, a, b = two
    x = _child(family.new_id())
    a.put_learner(x)
    held = b.get_learner(x.id)  # B is holding the object, as a request would
    a.get_learner(x.id).level["en"] = 4
    a.save()
    assert b.get_learner(x.id) is held  # same object ...
    assert held.level["en"] == 4  # ... with A's change
    held.level["ne"] = 3  # B's own change on top is kept and written
    b.save()
    assert a.get_learner(x.id).level == {"ne": 3, "en": 4}


def test_own_write_is_not_reread_as_newer(two):
    _, a, _ = two
    x = _child(family.new_id())
    a.put_learner(x)
    x.level["en"] = 2
    a.save()
    x.level["en"] = 3  # changed again, not saved yet: a read must not undo it
    assert a.get_learner(x.id).level["en"] == 3


def test_delete_on_one_instance_is_seen_by_the_other(two):
    _, a, b = two
    x = _child(family.new_id())
    a.put_learner(x)
    assert b.get_learner(x.id) is not None
    assert a.delete_learner(x.id)
    assert b.get_learner(x.id) is None
    assert x.id not in b.learners


def test_family_list_includes_children_added_elsewhere(two):
    _, a, b = two
    fid = family.new_id()
    first, second = _child(fid, "Sita"), _child(fid, "Ram")
    a.put_learner(first)
    token = family.current.set(fid)
    try:
        assert [x.id for x in b.list_learners()] == [first.id]
        a.put_learner(second)
        assert {x.id for x in b.list_learners()} == {first.id, second.id}
        assert len(b.family_learners(fid)) == 2
    finally:
        family.current.reset(token)


def test_accounts_are_read_through(two):
    _, a, b = two
    fid = family.new_id()
    a.put_account("sub-1", {"family": fid, "email": "p@example.com"})
    assert b.get_account("sub-1")["family"] == fid
    assert b.account_for_family(fid)["email"] == "p@example.com"
    assert b.get_account("sub-unknown") is None


def test_reads_are_cached_for_a_moment():
    db = FakeDB()
    st = FirestoreStore(db, "t_")
    st.load()
    x = _child(family.new_id())
    st.put_learner(x)
    before = db.reads
    for _ in range(5):  # one request asks for the same learner many times
        st.get_learner(x.id)
    assert db.reads - before <= 1


def test_firestore_down_serves_the_memory_copy(two, monkeypatch):
    db, a, _ = two
    x = _child(family.new_id())
    a.put_learner(x)

    def boom(self):
        raise RuntimeError("unavailable")

    monkeypatch.setattr(_Doc, "get", boom)
    assert a.get_learner(x.id) is x


# --- stories across instances ---


def _story(st, fid):
    from tests.test_prefetch import fake_result

    x = _child(fid)
    st.put_learner(x)
    return x, st.add_story(x.id, "ne", fake_result(x, ["सीता घर गइन्।"]))


def _reading():
    from athena.assess.align import Assessment, Insertion, WordResult

    return Assessment(words=[WordResult(0, "सीता", "सीता", "correct"), WordResult(1, "घर", None, "skipped", ["c:घ"])],
                      insertions=[Insertion("अ", 2)], words_correct=1, wcpm=30.0,
                      unit_errors={"c:घ": 1}, unit_correct={"c:स": 1})


def _ready(questions):
    from concurrent.futures import Future

    f = Future()
    f.set_result(questions)
    return f


def test_story_started_on_a_read_on_b_closed_on_c(two):
    from athena.mastery import Change
    from athena.questions import Question

    db, a, b = two
    c = FirestoreStore(db, "t_")
    c.load()
    fid = family.new_id()
    x, story = _story(a, fid)
    token = family.current.set(fid)
    try:
        story.questions = _ready([Question("Who went home?", "सीता", ["सीता", "घर", "राम"], {}, 0)])
        a.put_story(story, ("questions",))  # what the questions' done-callback does

        on_b = b.get_story(story.id)
        assert on_b is not None and on_b.result.sentences == ["सीता घर गइन्।"]
        assert on_b.questions.result()[0].options == ["सीता", "घर", "राम"]  # the same questions everywhere
        on_b.readings.append(_reading())
        b.put_story(on_b, ("readings",))

        on_c = c.get_story(story.id)
        assert on_c.readings == [_reading()]  # decoded to the same dataclasses
        assert [s.id for s in c.open_stories(x.id)] == [story.id]
        on_c.changes = [Change("c:स", "practicing", "mastered")]
        c.put_story(on_c, ("changes",))

        assert a.open_stories(x.id) == []  # closed elsewhere: A's own copy is updated
        assert story.changes == [Change("c:स", "practicing", "mastered")]
        assert story.readings == [_reading()]
    finally:
        family.current.reset(token)


def test_late_picture_does_not_undo_a_reading_made_elsewhere(two):
    db, a, b = two
    fid = family.new_id()
    _, story = _story(a, fid)
    token = family.current.set(fid)
    try:
        on_b = b.get_story(story.id)
        on_b.readings.append(_reading())
        b.put_story(on_b, ("readings",))
        a.set_image(story.id, "ready", "f" * 32 + ".png", 900)  # A's copy has no reading
        doc = db.data[f"t_stories/{story.id}"]
        assert doc["image_status"] == "ready" and len(doc["readings"]) == 1
        assert len(a.get_story(story.id).readings) == 1
    finally:
        family.current.reset(token)


def test_story_of_another_family_and_bad_ids_are_not_found(two):
    db, a, b = two
    _, story = _story(a, family.new_id())
    token = family.current.set(family.new_id())
    try:
        assert b.get_story(story.id) is None
        reads = db.reads
        assert b.get_story("../../t_accounts/x") is None and db.reads == reads  # never sent to Firestore
    finally:
        family.current.reset(token)


def test_deleting_a_learner_deletes_their_stories(two):
    db, a, _ = two
    x, story = _story(a, family.new_id())
    assert f"t_stories/{story.id}" in db.data
    a.delete_learner(x.id)
    assert f"t_stories/{story.id}" not in db.data


# --- races: two instances change the same thing at once ---


def _both_holding(a, b):
    """A child each instance has read and is in the middle of changing (no re-read in between)."""
    x = _child(family.new_id())
    a.put_learner(x)
    return x, a.get_learner(x.id), b.get_learner(x.id)


def test_learner_changes_on_two_instances_at_once_are_both_kept(two):
    db, a, b = two
    x, on_a, on_b = _both_holding(a, b)
    on_a.level["en"] = 4
    on_b.level["ne"] = 3
    a.save()
    b.save()  # B's copy is stale: the write is refused, B merges and writes again
    doc = db.data[f"t_learners/{x.id}"]
    assert doc["level"] == {"ne": 3, "en": 4}
    assert on_b.level == {"ne": 3, "en": 4}  # B's request object now has A's change too


def test_sessions_appended_on_two_instances_are_both_kept(two):
    _, a, b = two
    x, on_a, on_b = _both_holding(a, b)
    on_a.sessions.append({"at": 1.0, "lang": "en", "title": "on A"})
    on_b.sessions.append({"at": 2.0, "lang": "en", "title": "on B"})
    a.save()
    b.save()
    assert [s["title"] for s in a.get_learner(x.id).sessions] == ["on A", "on B"]


def test_same_value_changed_on_both_keeps_the_later_save_and_says_so(two, caplog):
    _, a, b = two
    x, on_a, on_b = _both_holding(a, b)
    on_a.level["en"] = 4
    on_b.level["en"] = 5
    a.save()
    b.save()
    assert a.get_learner(x.id).level["en"] == 5
    assert "changed on two instances at once" in caplog.text and "level.en" in caplog.text


def test_save_after_delete_elsewhere_drops_the_change(two, caplog):
    db, a, b = two
    x, _, on_b = _both_holding(a, b)
    a.delete_learner(x.id)
    on_b.level["en"] = 2
    b.save()  # no crash, and the child is not brought back
    assert f"t_learners/{x.id}" not in db.data and x.id not in b.learners
    assert "deleted on another instance" in caplog.text


def test_merge3_rules():
    from athena.firestore_store import merge3

    base = {"a": 1, "l": [1], "d": {"x": 1, "y": 1}}
    clashes = []
    out = merge3(base, {"a": 2, "l": [1, 2], "d": {"x": 2, "y": 1}},
                 {"a": 1, "l": [1, 3], "d": {"x": 1, "y": 3}, "new": 1}, clashes=clashes)
    assert out == {"a": 2, "l": [1, 3, 2], "d": {"x": 2, "y": 3}, "new": 1} and clashes == []
    assert merge3([1, 2], [1], [9], clashes=clashes) == [1] and clashes == [""]  # not appends: ours


def test_reading_survives_a_refresh_while_it_is_being_saved(two):
    """One instance: a reading is appended, another request refreshes the story (another
    instance wrote it meanwhile), then the reading is saved. It must not be dropped."""
    db, a, b = two
    fid = family.new_id()
    _, story = _story(a, fid)
    token = family.current.set(fid)
    try:
        assert b.get_story(story.id) is not None
        b.set_image(story.id, "ready", "f" * 32 + ".png", 900)  # B writes the story meanwhile
        story.readings.append(_reading())  # request 1, on A, before its put_story
        a.get_story(story.id)  # request 2 on A: the document is newer (B's picture)
        assert story.readings == [_reading()]
        a.put_story(story, ("readings",))
        assert len(db.data[f"t_stories/{story.id}"]["readings"]) == 1
        assert story.image_status == "ready"  # and the picture arrived too
    finally:
        family.current.reset(token)


def test_readings_saved_on_two_instances_at_once_are_both_kept(two):
    from dataclasses import replace

    db, a, b = two
    fid = family.new_id()
    _, story = _story(a, fid)
    token = family.current.set(fid)
    try:
        on_b = b.get_story(story.id)
        story.readings.append(_reading())
        on_b.readings.append(replace(_reading(), wcpm=45.0))
        a.put_story(story, ("readings",))
        b.put_story(on_b, ("readings",))
        assert sorted(r["wcpm"] for r in db.data[f"t_stories/{story.id}"]["readings"]) == [30.0, 45.0]
        assert len(a.get_story(story.id).readings) == 2
    finally:
        family.current.reset(token)


def test_question_taps_on_two_instances_are_merged(two):
    from athena.questions import Question

    db, a, b = two
    fid = family.new_id()
    _, story = _story(a, fid)
    token = family.current.set(fid)
    try:
        story.questions = _ready([Question("Who?", "सीता", ["सीता", "घर", "राम"], {}, 0),
                                  Question("Where?", "घर", ["सीता", "घर", "राम"], {}, 0)])
        a.put_story(story, ("questions",))
        on_b = b.get_story(story.id)
        story.questions.result()[0].tries.append("राम")
        on_b.questions.result()[1].tries.append("घर")
        a.put_story(story, ("questions",))
        b.put_story(on_b, ("questions",))
        saved = db.data[f"t_stories/{story.id}"]["questions"]
        assert [q["tries"] for q in saved] == [["राम"], ["घर"]]
    finally:
        family.current.reset(token)


def test_only_one_instance_can_close_a_story(two):
    _, a, b = two
    fid = family.new_id()
    _, story = _story(a, fid)
    token = family.current.set(fid)
    try:
        on_b = b.get_story(story.id)
        assert a.claim_close(story) is True
        assert b.claim_close(on_b) is False  # the second "done" elsewhere is refused
        assert a.claim_close(story) is False  # and on the same instance
        a.release_close(story)  # the close failed: it can be closed again
        assert b.claim_close(on_b) is True
    finally:
        family.current.reset(token)


def test_close_endpoint_counts_a_reading_once_and_frees_a_failed_close(own, monkeypatch):
    from fastapi.testclient import TestClient

    import athena.api as api
    from athena.store import store
    from tests.test_prefetch import fake_result

    c = TestClient(api.app, raise_server_exceptions=False)
    learner = store.get_learner("sita")
    own(c, learner)
    s = store.add_story(learner.id, "ne", fake_result(learner, ["सीता घर गइन्।"]))
    s.readings.append(_reading())
    assert store.claim_close(s)  # a close already running (another request)
    assert c.post("/api/session/close", json={"story_id": s.id}).status_code == 409
    store.release_close(s)

    def boom(*_a):
        raise RuntimeError("failed mid-close")

    monkeypatch.setattr(api, "_close", boom)
    assert c.post("/api/session/close", json={"story_id": s.id}).status_code == 500
    assert store.claim_close(s)  # the failed close let go of the story
    store.release_close(s)

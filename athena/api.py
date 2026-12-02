"""FastAPI app: JSON API under /api, built React app served from frontend/dist."""

import logging
from concurrent.futures import Future, ThreadPoolExecutor
from pathlib import Path

import asyncio

from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
import mimetypes

# The slim server image's type table lacks .webp (Pip's strips were served as octet-stream).
mimetypes.add_type("image/webp", ".webp")
from pydantic import BaseModel, Field, field_validator, model_validator

import hashlib
import threading
import re
import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Literal

from athena import family as families
from athena import media
from athena.dashboard import summarize, used_minutes_today
from athena.diagnostic import diagnostic, place
from athena.agents import illustrator
from athena.agents.planner import plan
from athena.assess import stt
from athena.assess.align import assess, discount_hesitant, fold, tokens
from athena.assess.parts import word_parts
from athena import phrases, tts
from athena.config import settings
from athena.generate import generate, name_tokens
from athena.lexicon import verifier_for
from athena.mastery import Change, UnitState, allowed, apply_session, practice_targets
from athena.maths_progress import MAX_LEVEL as MATHS_MAX_LEVEL
from athena.progression import LEVELS, MAX_PRACTICING, next_level, next_units, should_introduce, size_cap
from athena.models import Language
from athena.ratelimit import RateLimit
from athena.profile import (ANIMALS, SETTINGS, ActivityId, AgeId, AnimalId, AvatarId, FoodId, GenderId, GoalId,
                            LanguagesId, SettingId, StartId, avatar_of, avatar_url, buddy, personal_themes)
from athena.store import Learner, Story, new_learner, store
from athena.names import devanagari_name

log = logging.getLogger("athena")
app = FastAPI(title="Athena")
app.add_middleware(families.FamilyMiddleware)  # every /api call belongs to one family (athena/family.py)
INSTANCE = uuid.uuid4().hex[:8]  # this process: which Cloud Run instance served a request (scripts/scalecheck.py)


HOUSEKEEP_EVERY_S = 600
_last_housekeep = time.monotonic()


THREADS = 100  # above Cloud Run's --concurrency (80), so it is the real cap
_threads_set = False


@app.middleware("http")
async def instance_header(request: Request, call_next):
    global _last_housekeep, _threads_set
    if not _threads_set:  # sync routes wait on Gemini/STT in threads; anyio's default is 40
        import anyio.to_thread

        anyio.to_thread.current_default_thread_limiter().total_tokens = THREADS
        _threads_set = True
    if time.monotonic() - _last_housekeep > HOUSEKEEP_EVERY_S:
        _last_housekeep = time.monotonic()
        _pool.submit(_housekeep)  # off the request path
    response = await call_next(request)
    response.headers["X-Athena-Instance"] = INSTANCE
    return response


def _housekeep(now: float | None = None) -> None:
    """Keep a long-lived instance's memory flat (Cloud Run: the disk is memory too).
    Everything dropped is in Firestore / history, or can be made again."""
    from athena import diskcache, gloss, names, narration
    from athena.agents import coach

    now = now or time.time()
    try:
        store.prune(now)
        for table, keep in ((_maths, MATHS_KEEP_S), (_teach, MATHS_KEEP_S), (_prefetch, PREFETCH_TTL_S)):
            for k, v in list(table.items()):
                at = v["at"] if isinstance(v, dict) else v[0]
                if now - at > keep:
                    table.pop(k, None)
        coach.prune()
        diskcache.trim([tts.CACHE, narration.TIMING_CACHE, gloss.CACHE, names.CACHE],
                       settings().cache_max_mb * 1_000_000)
    except Exception:  # noqa: BLE001 - housekeeping never breaks anything
        log.exception("housekeeping failed")

_pool = ThreadPoolExecutor(max_workers=8)
story_limit = RateLimit(per_ip=6, global_=40)
STORY_BUDGET_S = 20  # a child should not wait longer; past it the verified fallback is served

DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"


# --- schemas -------------------------------------------------------------------


class UnitOut(BaseModel):
    unit: str
    state: str  # mastered | practicing | unseen | excluded
    streak: int
    seen: int
    cooldown: int


class StageOut(BaseModel):
    """Reading level 1-10 (athena/stages.py), with progress to the next level."""

    n: int
    name: str
    next_name: str | None
    mastered: int
    start: int
    next_at: int
    total: int


def stage_out(language: str, units) -> StageOut:
    from athena.stages import stage

    st = stage(language, units)
    return StageOut(n=st.n, name=st.name, next_name=st.next_name, mastered=st.mastered, start=st.start,
                    next_at=st.next_at, total=st.total)


class LearnerOut(BaseModel):
    id: str
    name: dict[str, str]
    avatar: str  # cartoon animal id (athena/profile.py AVATARS)
    avatar_url: str
    mastery: dict[str, list[str]]  # units stories may use now
    units: dict[str, list[UnitOut]]
    level: dict[str, int]  # story size 1..level_max (progression.LEVELS)
    level_max: int = 1
    stage: dict[str, StageOut]  # reading level 1-10 per language
    recent_accuracy: dict[str, list[float]]  # last 5 sessions, oldest first
    profile: dict[str, str]
    settings: dict[str, int]
    maths_level: dict[str, int]
    maths_level_max: int = 1  # maths_progress.MAX_LEVEL
    used_today: int = 0  # minutes today (reading + maths): the daily goal on the card
    read_at: list[float] = []  # when the child read in the last 8 days (the week strip: days they came)
    controls: dict  # {"maths", "teach", "pictures": bool, "avoid_themes": [theme text]}
    friends: list[dict] = []  # [{"ne", "en", "gender"}], up to 3


EN_NAME = r"^[A-Za-z][A-Za-z ]*$"


class FriendIn(BaseModel):
    """A best friend: first name in one script or both; a friend is only in stories of a script given."""

    name_ne: str = Field(default="", max_length=20)
    name_en: str = Field(default="", max_length=20)
    gender: GenderId = "unspecified"

    @field_validator("name_ne")
    @classmethod
    def _ne(cls, v: str) -> str:
        return devanagari_name(v) if v.strip() else ""

    @field_validator("name_en")
    @classmethod
    def _en(cls, v: str) -> str:
        v = " ".join(v.split())
        if v and not re.match(EN_NAME, v):
            raise ValueError("name must be written in letters A-Z")
        return v

    @model_validator(mode="after")
    def _named(self) -> "FriendIn":
        if not self.name_ne and not self.name_en:
            raise ValueError("a friend needs a name")
        return self

    def stored(self) -> dict:
        return {"ne": self.name_ne, "en": self.name_en, "gender": self.gender}


class LearnerCreate(BaseModel):
    """Fixed choices only: these values reach the model prompt."""

    name_ne: str = Field(min_length=1, max_length=20)
    name_en: str = Field(min_length=1, max_length=20, pattern=EN_NAME)
    favorite_animal: AnimalId
    favorite_food: FoodId
    gender: GenderId = "unspecified"
    setting: SettingId
    start: StartId
    # onboarding (all optional, fixed choices)
    age: AgeId | None = None
    languages: LanguagesId = "both"
    activity: ActivityId | None = None
    daily_goal: GoalId = "10"
    avatar: AvatarId | None = None  # the child's own picture; a steady default if not chosen
    friends: list[FriendIn] = Field(default_factory=list, max_length=3)

    @field_validator("name_ne")
    @classmethod
    def _ne(cls, v: str) -> str:
        return devanagari_name(v)


class ChangeOut(BaseModel):
    unit: str
    before: str
    after: str


class CloseRequest(BaseModel):
    story_id: str


class CloseOut(BaseModel):
    story_id: str
    accuracy: float
    level_before: int
    level_after: int
    stage_before: StageOut
    stage_after: StageOut
    changes: list[ChangeOut]  # before "unseen" = newly introduced unit
    learner: LearnerOut


class ViolationLog(BaseModel):
    word: str
    unit: str | None
    index: int
    reason: str


class AttemptLog(BaseModel):
    n: int
    title: str
    sentences: list[str]
    violations: list[ViolationLog]
    ms: int
    model: str


class DisplayWord(BaseModel):
    text: str  # as shown, punctuation attached
    indices: list[int]  # reference word indices it covers (for read-aloud outcomes)


class StoryOut(BaseModel):
    id: str
    learner_id: str
    language: Language
    theme: str
    title: str
    sentences: list[str]
    outcome: str
    units_used: list[str]
    attempts: list[AttemptLog]
    total_latency_ms: int
    image_status: str
    image_url: str | None
    image_latency_ms: int | None
    display: list[list[DisplayWord]]
    letters: list[dict] = []  # letter mode only: [{unit, example, practising}]


class WordOut(BaseModel):
    index: int
    expected: str
    heard: str | None
    outcome: str
    error_units: list[str]


class InsertionOut(BaseModel):
    word: str
    before_index: int


class ReadOut(BaseModel):
    story_id: str
    transcript: str
    engine: str
    stt_ms: int
    words: list[WordOut]
    insertions: list[InsertionOut]
    words_correct: int
    wcpm: float
    unit_errors: dict[str, int]
    unit_correct: dict[str, int]
    reteach: dict | None = None  # {"index", "reason": "repeat" | "pause"}: open the help card for this word


class StartRequest(BaseModel):
    learner_id: str
    language: Language
    theme: str | None = None


def learner_out(learner: Learner) -> LearnerOut:
    return LearnerOut(
        id=learner.id,
        name=learner.name,
        avatar=avatar_of(learner.id, learner.avatar),
        avatar_url=avatar_url(learner.id, learner.avatar),
        mastery={lang: sorted(units) for lang, units in learner.mastery.items()},
        units={
            lang: [UnitOut(unit=sig, **u.__dict__) for sig, u in sorted(units.items())]
            for lang, units in learner.units.items()
        },
        level=learner.level,
        level_max=max(LEVELS),
        stage={lang: stage_out(lang, units) for lang, units in learner.units.items()},
        recent_accuracy={lang: [round(a, 2) for a in h[-5:]] for lang, h in learner.history.items()},
        profile=learner.profile,
        settings=learner.settings,
        maths_level={lang: st.get("level", 1) for lang, st in learner.maths.items()},
        maths_level_max=MATHS_MAX_LEVEL,
        controls=learner.controls,
        friends=learner.friends,
        used_today=_used_today(learner),
        read_at=[x["at"] for x in learner.sessions if x.get("at") and time.time() - x["at"] < 8 * 86400],
    )


def display_words(language: str, sentences: list[str]) -> list[list[DisplayWord]]:
    """Whitespace chunks as shown on screen, mapped to reference token indices."""
    out, idx = [], 0
    for sentence in sentences:
        line = []
        for chunk in sentence.split():
            n = len(tokens(language, chunk))
            line.append(DisplayWord(text=chunk, indices=list(range(idx, idx + n))))
            idx += n
        out.append(line)
    return out


def pictures_on(learner_id: str) -> bool:
    """The parent's story-pictures switch. Off hides every story picture, even ones made earlier."""
    learner = store.get_learner(learner_id)
    return not learner or learner.controls.get("pictures", True)


def _media_url(image_id: str | None, shown: bool) -> str | None:
    return f"/api/media/{image_id}" if image_id and shown else None


def story_out(s: Story) -> StoryOut:
    r = s.result
    shown = pictures_on(s.learner_id)
    return StoryOut(
        id=s.id,
        learner_id=s.learner_id,
        language=s.language,
        theme=r.plan.theme,
        title=r.title,
        sentences=r.sentences,
        outcome=r.outcome,
        units_used=r.units_used,
        attempts=[
            AttemptLog(
                n=a.n,
                title=a.title,
                sentences=a.sentences,
                violations=[
                    ViolationLog(word=v.word, unit=v.unit, index=v.word_index, reason=v.reason) for v in a.violations
                ],
                ms=a.latency_ms,
                model=a.usage.model,
            )
            for a in r.attempts
        ],
        total_latency_ms=r.total_latency_ms,
        image_status=s.image_status if shown else "off",
        image_url=_media_url(s.image_id, shown),
        image_latency_ms=s.image_latency_ms,
        display=display_words(s.language, r.sentences),
    )


# --- routes --------------------------------------------------------------------


@app.get("/api/health")
def health(request: Request) -> dict:
    """client: the address rate limits count for this caller (a deploy check: send a made-up
    X-Forwarded-For and this must still be your own address)."""
    return {"ok": True, "client": RateLimit.client_ip(request)}


family_limit = RateLimit(per_ip=20, global_=300, window_s=3600)  # new families (demo copies) per hour
join_limit = RateLimit(per_ip=10, global_=100)
MAX_LEARNERS_PER_FAMILY = 10


@app.get("/api/learners", response_model=list[LearnerOut])
def list_learners(request: Request) -> list[LearnerOut]:
    """This family's children. A new family first gets its own copies of the demo children."""
    if not store.list_learners():
        try:
            family_limit(request)  # copies cost storage: bounded per IP (crawlers, scripts)
        except HTTPException:
            return []
        store.ensure_family()
    return [learner_out(x) for x in store.list_learners()]


class FamilyOut(BaseModel):
    code: str  # opens this family on another device; a secret, shown to grown-ups only
    learners: int
    email: str | None = None  # signed in with Google as
    google_client_id: str | None = None  # "Sign in with Google" offered when configured


class FamilyJoin(BaseModel):
    code: str = Field(min_length=16, max_length=24)


def _family_out(fid: str) -> FamilyOut:
    acct = store.account_for_family(fid)
    return FamilyOut(code=families.pretty(fid), learners=len(store.family_learners(fid)),
                     email=acct.get("email") if acct else None,
                     google_client_id=settings().google_oauth_client_id or None)


@app.get("/api/family", response_model=FamilyOut)
def get_family() -> FamilyOut:
    return _family_out(families.current.get())


class GoogleSignIn(BaseModel):
    credential: str = Field(min_length=20, max_length=4096)  # the ID token from Google's button


auth_limit = RateLimit(per_ip=10, global_=100)


@app.post("/api/auth/google", response_model=FamilyOut, dependencies=[Depends(auth_limit)])
def google_sign_in(req: GoogleSignIn, request: Request, response: Response) -> FamilyOut:
    """Keep progress with a Google account. The ID token is verified with Google's keys
    (signature, audience = our client id, issuer, expiry). We keep only the account id and
    email, to find this family again on any device. New account: this family becomes its
    family. Known account: this browser's own children move into it and the browser switches."""
    from google.auth.transport import requests as g_requests
    from google.oauth2 import id_token

    client_id = settings().google_oauth_client_id
    if not client_id:
        raise HTTPException(404, "Google sign-in is not set up")
    try:
        info = id_token.verify_oauth2_token(req.credential, g_requests.Request(), client_id)
    except ValueError:
        raise HTTPException(401, "sign-in failed") from None
    if info.get("iss") not in ("accounts.google.com", "https://accounts.google.com") or not info.get("email_verified"):
        raise HTTPException(401, "sign-in failed")
    sub, email = info["sub"], info.get("email", "")
    here = families.current.get()
    acct = store.get_account(sub)
    if acct is None:
        store.put_account(sub, {"family": here, "email": email})
        return _family_out(here)
    target = acct["family"]
    if target != here:
        store.move_family(here, target)
        secure = request.headers.get("x-forwarded-proto", request.url.scheme) == "https"
        response.headers["set-cookie"] = families.cookie_header(target, secure)
    return _family_out(target)


@app.post("/api/auth/signout", response_model=FamilyOut)
def sign_out(request: Request, response: Response) -> FamilyOut:
    """This browser starts a fresh family; the account's family stays, back on next sign-in."""
    fid = families.new_id()
    secure = request.headers.get("x-forwarded-proto", request.url.scheme) == "https"
    response.headers["set-cookie"] = families.cookie_header(fid, secure)
    return FamilyOut(code=families.pretty(fid), learners=0)


@app.post("/api/family/join", response_model=FamilyOut, dependencies=[Depends(join_limit)])
def join_family(req: FamilyJoin, request: Request, response: Response) -> FamilyOut:
    """Open the same family on this device with its code. Only an existing family can be joined."""
    fid = families.valid_code(req.code)
    if not fid or not store.family_learners(fid):
        raise HTTPException(404, "no family with this code")
    secure = request.headers.get("x-forwarded-proto", request.url.scheme) == "https"
    response.headers["set-cookie"] = families.cookie_header(fid, secure)
    return _family_out(fid)


create_limit = RateLimit(per_ip=10, global_=60)


class CardOut(BaseModel):
    id: str
    text: str
    options: list[str] = []  # listen cards: tiles to tap


class TierOut(BaseModel):
    number: int
    name: str
    always: bool
    kind: str
    cards: list[CardOut]


class DiagnosticOut(BaseModel):
    language: Language
    pass_rate: float
    tiers: list[TierOut]


class PlacementRequest(BaseModel):
    language: Language
    responses: dict[str, bool]  # card id -> read it
    times_ms: dict[str, int] = {}  # card id -> how long the card took (quick sentences place higher)


class PlacementOut(BaseModel):
    level: int
    reached_tier: int
    mastered: int
    practicing: list[str]
    learner: LearnerOut


def _seed(learner_id: str) -> int:
    """Same learner, same cards: the placement is recomputed from the same deck."""
    return int(hashlib.sha256(learner_id.encode()).hexdigest()[:8], 16)


@app.get("/api/learners/{learner_id}/diagnostic/{language}", response_model=DiagnosticOut)
def get_diagnostic(learner_id: str, language: Language) -> DiagnosticOut:
    from athena.diagnostic import PASS

    if not store.get_learner(learner_id):
        raise HTTPException(404, "learner not found")
    tiers = diagnostic(language, seed=_seed(learner_id))
    return DiagnosticOut(
        language=language,
        pass_rate=PASS,
        tiers=[
            TierOut(number=t.number, name=t.name, always=t.always, kind=t.kind,
                    cards=[CardOut(id=c.id, text=c.text, options=list(c.options)) for c in t.cards])
            for t in tiers
        ],
    )


sound_limit = RateLimit(per_ip=60, global_=300)


@app.get("/api/diagnostic/{language}/sound/{text}", dependencies=[Depends(sound_limit)])
def diagnostic_sound(language: Language, text: str) -> Response:
    """Spoken letter for a listen-and-tap card. Only the diagnostic's own letters."""
    from athena.diagnostic import _EN_SET1, _EN_SET2, _NE_T1, _NE_T2

    allowed_texts = set(_NE_T1 + _NE_T2) if language == "ne" else set(_EN_SET1 + _EN_SET2)
    if text not in allowed_texts:
        raise HTTPException(404, "not a diagnostic letter")
    return Response(
        tts.speak_word(language, tts.letter_phrase(language, text)),
        media_type="audio/wav",
        headers={"Cache-Control": "public, max-age=86400"},  # the card game preloads these
    )


@app.post("/api/learners/{learner_id}/placement", response_model=PlacementOut)
def set_placement(learner_id: str, req: PlacementRequest) -> PlacementOut:
    """Score the card check and set the learner's starting units and level for that language."""
    learner = store.get_learner(learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    tiers = diagnostic(req.language, seed=_seed(learner_id))
    known_ids = {c.id for t in tiers for c in t.cards}
    if not req.responses or not set(req.responses) <= known_ids:
        raise HTTPException(400, "responses must be card ids from this learner's diagnostic")
    p = place(req.language, tiers, req.responses, {k: v for k, v in req.times_ms.items() if k in known_ids})
    units = {u: UnitState("mastered", streak=3, seen=3) for u in p.mastered}
    units.update({u: UnitState("practicing", streak=0, seen=0) for u in p.practicing})
    learner.units[req.language] = units
    # the letter game's result, with the child's age as a floor (athena/start.py)
    from athena.start import start_levels

    story_size, maths_level = start_levels(p.level, learner.profile.get("age"))
    learner.level[req.language] = story_size
    learner.maths = {**learner.maths, req.language: {"level": maths_level, "recent": []}}
    learner.history[req.language] = []
    # where the letter game placed the child: their quest starts here (athena/quest.py)
    from athena.stages import stage
    learner.settings = {**learner.settings, f"placed_{req.language}": stage(req.language, units).n}
    store.save()
    return PlacementOut(
        level=learner.level[req.language],  # with the age floor
        reached_tier=p.reached_tier,
        mastered=len(p.mastered),
        practicing=p.practicing,
        learner=learner_out(learner),
    )


@app.post("/api/learners", response_model=LearnerOut, status_code=201, dependencies=[Depends(create_limit)])
def create_learner(req: LearnerCreate) -> LearnerOut:
    if len(store.list_learners()) >= MAX_LEARNERS_PER_FAMILY:
        raise HTTPException(409, "too many learners in this family")
    profile = {
        "favorite_animal": req.favorite_animal,
        "favorite_food": req.favorite_food,
        "setting": req.setting,
        "gender": req.gender,
        "languages": req.languages,
        "daily_goal": req.daily_goal,
    }
    if req.age:
        profile["age"] = req.age
    if req.activity:
        profile["activity"] = req.activity
    learner = new_learner(req.name_ne, req.name_en.strip(), profile, req.start)
    learner.avatar = avatar_of(learner.id, req.avatar)
    learner.friends = [f.stored() for f in req.friends]
    # The daily time asked at onboarding IS the parent's limit (it used to be a separate "goal",
    # so the grown-ups page showed "no limit" after a parent had chosen 15 minutes).
    learner.settings = {**learner.settings, "daily_minutes": int(req.daily_goal)}
    store.put_learner(learner)
    return learner_out(learner)


@app.delete("/api/learners/{learner_id}", status_code=204)
def delete_learner(learner_id: str) -> Response:
    """Remove a learner and everything stored about them (parent request / end of pilot)."""
    if not store.delete_learner(learner_id):
        raise HTTPException(404, "learner not found")
    return Response(status_code=204)


class UnitStateOut(BaseModel):
    unit: str
    state: str


class QuestStopOut(BaseModel):
    kind: Literal["start", "letters", "stories", "speed"]
    n: int
    done: bool
    locked: bool
    units: list[UnitStateOut]


class QuestOut(BaseModel):
    current: int  # index of the child's current stop (the last one when everything is done)
    stops: list[QuestStopOut]


@app.get("/api/learners/{learner_id}/quest/{language}", response_model=QuestOut)
def get_quest(learner_id: str, language: Language) -> QuestOut:
    """The child's quest path: from where the letter game placed them, through the letter
    levels, bigger stories and faster reading. Pure code (athena/quest.py)."""
    from athena.quest import quest

    learner = store.get_learner(learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    stops, current = quest(language, learner.units.get(language, {}), learner.settings.get(f"placed_{language}", 1),
                           learner.level.get(language, 1), learner.sessions)
    return QuestOut(current=current, stops=[
        QuestStopOut(kind=s.kind, n=s.n, done=s.done, locked=s.locked,
                     units=[UnitStateOut(unit=u, state=st) for u, st in s.units]) for s in stops])


class GrowthPoint(BaseModel):
    day: str
    mastered: int
    level: int
    wcpm: float | None = None  # that day's words correct a minute (median), when read aloud
    accuracy: float | None = None  # that day's share of words read right (median)


class GrowthNow(BaseModel):
    mastered: int
    level: int


class GrowthOut(BaseModel):
    readings: int
    since: float | None
    start: GrowthNow  # where the letter game placed the child
    now: GrowthNow
    total: int  # letters/sounds in the teaching order
    speed_start: float | None  # words correct a minute: the first readings ...
    speed_now: float | None  # ... and the latest
    benchmark: int  # a guide: Nepali 45 (Nepal grade 3), English 60
    timeline: list[GrowthPoint]
    days_per_week: int  # the parent's plan
    reading_time: int  # minutes after midnight
    understood: int = 0  # story questions right on the first tap (last 20) ...
    asked: int = 0  # ... of this many (UX-G)


@app.get("/api/learners/{learner_id}/growth/{language}", response_model=GrowthOut)
def get_growth(learner_id: str, language: Language) -> GrowthOut:
    """How the child has grown since the letter game (athena/growth.py): pure code over stored readings."""
    from athena.growth import growth

    learner = store.get_learner(learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    g = growth(language, learner.units.get(language, {}), learner.sessions)
    answers = [ok for _, ok in learner.understood.get(language, [])][-20:]
    return GrowthOut(**g, days_per_week=learner.settings.get("days_per_week", PLAN_DAYS),
                     reading_time=learner.settings.get("reading_time", PLAN_TIME),
                     understood=sum(answers), asked=len(answers))


PLAN_DAYS, PLAN_TIME = 5, 18 * 60 + 30  # default plan: 5 days a week, at 6:30 in the evening


class PlanIn(BaseModel):
    days_per_week: int = Field(ge=1, le=7)
    reading_time: int = Field(ge=0, le=24 * 60 - 1)  # minutes after midnight


@app.put("/api/learners/{learner_id}/plan", response_model=LearnerOut)
def set_plan(learner_id: str, req: PlanIn) -> LearnerOut:
    """The parent's reading plan: how many days a week, and when (a prompt for the parent, not the child)."""
    learner = store.get_learner(learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    learner.settings = {**learner.settings, "days_per_week": req.days_per_week, "reading_time": req.reading_time}
    store.save()
    return learner_out(learner)


# Nepal's school week is Sunday-Friday: reading days fill it from Sunday, Saturday only for 1 or 7.
PLAN_WEEKDAYS = {1: "SA", 2: "MO,TH", 3: "SU,TU,TH", 4: "SU,MO,WE,TH", 5: "SU,MO,TU,WE,TH",
                 6: "SU,MO,TU,WE,TH,FR", 7: "SU,MO,TU,WE,TH,FR,SA"}


def _plan_event(learner_id: str) -> dict:
    """The plan as one weekly event, shared by the .ics file and Google Calendar. Start is a
    floating local time (no zone): the .ics follows the phone's zone, the browser adds its own for Google."""
    learner = store.get_learner(learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    days = learner.settings.get("days_per_week", PLAN_DAYS)
    t = learner.settings.get("reading_time", PLAN_TIME)
    mins = learner.settings.get("daily_minutes", 0) or 15
    first = (datetime.now() + timedelta(days=1)).replace(hour=t // 60, minute=t % 60, second=0, microsecond=0)
    name = f"{learner.name.get('ne', '')} · {learner.name.get('en', '')}".strip(" ·")
    return {"learner": learner, "start": first, "end": first + timedelta(minutes=mins), "minutes": mins,
            "rrule": f"RRULE:FREQ=WEEKLY;BYDAY={PLAN_WEEKDAYS[days]}",
            "summary": f"Athena: {name} पढ्ने समय / reading time",
            "description": "Open Athena and read today's story together."}


@app.get("/api/learners/{learner_id}/plan.ics")
def plan_calendar(learner_id: str) -> Response:
    """The plan as a calendar file the parent adds to their phone: a weekly reading time with a
    reminder. Floating local time, so it follows the phone's time zone."""
    e = _plan_event(learner_id)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    lines = [
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Athena//reading plan//EN", "CALSCALE:GREGORIAN",
        "BEGIN:VEVENT", f"UID:athena-{e['learner'].id}@athena", f"DTSTAMP:{stamp}",
        f"DTSTART:{e['start'].strftime('%Y%m%dT%H%M%S')}", f"DURATION:PT{e['minutes']}M",
        e["rrule"], f"SUMMARY:{e['summary']}", f"DESCRIPTION:{e['description']}",
        "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Athena reading time", "TRIGGER:-PT0M", "END:VALARM",
        "END:VEVENT", "END:VCALENDAR",
    ]
    return Response("\r\n".join(lines) + "\r\n", media_type="text/calendar",
                    headers={"Content-Disposition": 'attachment; filename="athena-reading.ics"', "Cache-Control": "private"})


class PlanEventOut(BaseModel):
    """A Google Calendar event body (events.insert), less the time zone the browser adds."""
    id: str  # stable per learner, so adding again updates the one event instead of a copy
    summary: str
    description: str
    start: str  # local date-time, no zone
    end: str
    recurrence: list[str]


@app.get("/api/learners/{learner_id}/plan/event", response_model=PlanEventOut)
def plan_event(learner_id: str) -> PlanEventOut:
    """The plan for Google Calendar. The browser writes it with the parent's own Google token
    (calendar.events scope, asked for only on this tap); the server never sees that token."""
    e = _plan_event(learner_id)
    # Google event ids: 5-1024 chars of base32hex (0-9, a-v); a hex digest fits
    eid = "athena" + hashlib.sha256(f"plan:{e['learner'].id}".encode()).hexdigest()[:32]
    return PlanEventOut(id=eid, summary=e["summary"], description=e["description"],
                        start=e["start"].strftime("%Y-%m-%dT%H:%M:%S"), end=e["end"].strftime("%Y-%m-%dT%H:%M:%S"),
                        recurrence=[e["rrule"]])


@app.get("/api/learners/{learner_id}", response_model=LearnerOut)
def get_learner(learner_id: str) -> LearnerOut:
    learner = store.get_learner(learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    return learner_out(learner)


@app.post("/api/session/start", response_model=StoryOut, dependencies=[Depends(story_limit)])
def start_session(req: StartRequest) -> StoryOut:
    learner = store.get_learner(req.learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    limit = learner.settings.get("daily_minutes", 0)
    if limit and _used_today(learner) >= limit:
        # Parent's daily limit: a friendly stop, shown to the child as "see you tomorrow".
        raise HTTPException(403, "daily_limit")
    units = learner.units[req.language]
    # Too few readable words for any real story: letter practice instead (no model call).
    from athena.letters import MIN_STORY_WORDS, letter_cards
    from athena.lexicon import decodable_words

    if len(decodable_words(req.language, allowed(units))) < MIN_STORY_WORDS:
        return StoryOut(
            id="", learner_id=learner.id, language=req.language, theme="letters", title="", sentences=[],
            outcome="letters", units_used=[], attempts=[], total_latency_ms=0, image_status="failed",
            image_url=None, image_latency_ms=None, display=[], letters=letter_cards(req.language, units),
        )
    # Prepared while the child looked at their last result (see _prefetch_next)? Used when the
    # child did not pick a theme, or picked the prepared one.
    if (ready := _take_prefetched(learner, req.language, req.theme)):
        result, image_future = ready
    else:
        result, image_future = _compose(learner, req.language, req.theme)
    return story_out(_publish(learner, req.language, result, image_future))


PREFETCH_ENGINE = "adk"  # background stories: the ADK agent's better Nepali, its time hidden
PREFETCH_BUDGET_S = 45  # the child is on the result screen meanwhile


def effective_size(learner: Learner, language: Language) -> int:
    """The story size to write at now: the child's size, capped by how many words they can read
    (progression.size_cap). Used to plan, and to check a prepared story still fits."""
    from athena.lexicon import decodable_words

    words = len(decodable_words(language, allowed(learner.units[language])))
    return min(learner.level[language], size_cap(language, words))


def learner_names(learner: Learner, language: str) -> frozenset[str]:
    """Names always allowed in this child's stories: their own and their best friends'."""
    return name_tokens([learner.name.get(language, ""), *(f.get(language, "") for f in learner.friends)])


def friends_in(learner: Learner, language: str) -> list[dict]:
    """Best friends named in this language, for the story plan."""
    return [{"name": f[language], "gender": f.get("gender", "unspecified")} for f in learner.friends if f.get(language)]


def _compose(learner: Learner, language: Language, theme: str | None = None, engine: str | None = None,
             budget_s: float = STORY_BUDGET_S):
    """Plan + generate + verify a story, with its picture started in parallel. Not stored yet."""
    units = learner.units[language]
    revisit, recent_themes, recent_titles = _recent(learner, language)
    p = plan(
        language,
        allowed(units),
        learner.name[language],
        theme=theme,
        target_units=practice_targets(units)[:3] or None,  # practise what is being learned
        level=effective_size(learner, language),  # capped by readable words
        personal=personal_themes(learner.profile.get("favorite_animal"), learner.profile.get("favorite_food"),
                        learner.profile.get("activity")),
        setting=SETTINGS.get(learner.profile.get("setting", "")),
        child_gender=learner.profile.get("gender", "unspecified"),
        avoid=frozenset(learner.controls.get("avoid_themes", [])),
        recent=recent_themes,
        recent_titles=recent_titles,
        revisit_words=revisit,
        friends=friends_in(learner, language),
    )
    # Image starts now from the theme; text is generated + verified meanwhile.
    if learner.controls.get("pictures", True):
        image_future = _pool.submit(illustrator.illustrate, p.theme, p.child_gender)
    else:  # parent turned story pictures off: no image call at all
        image_future = Future()
        image_future.set_exception(PicturesOff())
    result = generate(p, budget_s=budget_s, engine=engine)
    if result.outcome == "wordlist":
        # No model draft and no template (e.g. quota exhausted): a ready-made story this child
        # can read beats a bare list of words. The verifier decides, against the child's letters.
        from athena import shelf

        names = learner_names(learner, language)
        v = verifier_for(language, allowed(units), names)
        if (found := shelf.readable(learner, language, v, _read_titles(learner, language))):
            image_future.cancel()
            return found
    text = " ".join([result.title, *result.sentences])
    off_theme = bool(p.key_words) and not any(k in text for k in p.key_words)  # e.g. pruned away
    if (result.outcome in ("template", "wordlist") or off_theme) and learner.controls.get("pictures", True):
        # The text is not about the planned theme: draw what the child will read instead, so the
        # picture never shows a mango for a story without one (pilot 2026-11-23).
        image_future.cancel()
        image_future = _pool.submit(illustrator.illustrate, " ".join([result.title, *result.sentences]),
                                     p.child_gender)
    return result, image_future


def _read_titles(learner: Learner, language: Language) -> list[str]:
    """Titles of the stories this child was given in this language, newest first (for the shelf)."""
    try:
        return [r["title"] for r in store.history.stories(learner.id)
                if r.get("lang") == language and r.get("title")]
    except Exception:  # noqa: BLE001 - history is a nice-to-have, never a blocker
        log.exception("history unavailable for %s", learner.id)
        return []


REVISIT_MAX = 3  # misread words brought back per story
RECENT_STORIES = 6  # stories the next one should differ from


def _recent(learner: Learner, language: Language) -> tuple[list[str], frozenset[str], list[str]]:
    """(words to revisit, recent base themes, recent titles) from the child's own history.
    Revisit words: misread or skipped in the last readings, newest first, and readable NOW
    (the verifier decides), so a story never brings back a word the child cannot decode."""
    from athena.agents.planner import base_theme

    try:
        records = [r for r in store.history.stories(learner.id) if r.get("lang") == language]
    except Exception:  # noqa: BLE001 - history is a nice-to-have for planning, never a blocker
        log.exception("history unavailable for %s", learner.id)
        return [], frozenset(), []
    recent = records[:RECENT_STORIES]
    themes = frozenset(base_theme(r["theme"]) for r in recent if r.get("theme"))
    titles = [r["title"] for r in recent if r.get("title")]
    names = learner_names(learner, language)
    v = verifier_for(language, allowed(learner.units[language]), names)
    revisit: list[str] = []
    for r in records[:5]:
        for reading in reversed(r.get("readings", [])[-1:]):  # the child's latest try of that story
            for w in reading.get("words", []):
                word = w.get("expected", "")
                if (w.get("outcome") in ("substituted", "omitted") and len(word) > 1 and word not in revisit
                        and word not in names and v.verify(word).ok):
                    revisit.append(word)
        if len(revisit) >= REVISIT_MAX:
            break
    return revisit[:REVISIT_MAX], themes, titles


class PicturesOff(Exception):
    """The parent turned story pictures off: no illustration is made."""


def _publish(learner: Learner, language: Language, result, image_future) -> Story:
    """Store a composed story for this child, log it, attach its picture when ready."""
    if not learner.controls.get("pictures", True):
        # Shelf stories (and ones prepared before the switch changed) carry a picture already:
        # the parent's switch wins at the moment the story is given, whatever path made it.
        image_future.cancel()
        image_future = Future()
        image_future.set_exception(PicturesOff())
    story = store.add_story(learner.id, language, result)
    store.history.append(
        learner.id,
        {
            "type": "story",
            "story_id": story.id,
            "at": story.created_at,
            "lang": language,
            "title": result.title,
            "sentences": result.sentences,
            "theme": result.plan.theme,
            "level": result.plan.level,
            "outcome": result.outcome,
            "units_used": result.units_used,
            "target_units": result.plan.target_units,  # what it practises ("why this story")
            "revisit_words": result.plan.revisit_words,  # misread words it brings back
            "safety": result.safety,
            "attempts": [
                {"n": a.n, "ms": a.latency_ms, "violations": [[v.word, v.unit, v.reason] for v in a.violations]}
                for a in result.attempts
            ],
        },
    )

    def _done(fut) -> None:
        if isinstance(fut.exception(), PicturesOff):
            store.set_image(story.id, "off", None, None)
            return
        try:
            data, mime, _usage, ms = fut.result()
            image_id = media.save(data, mime)
            store.set_image(story.id, "ready", image_id, ms)
            store.history.append(learner.id, {"type": "image", "story_id": story.id, "image_id": image_id})
        except Exception:
            log.exception("illustration failed for story %s", story.id)
            store.set_image(story.id, "failed", None, None)

    image_future.add_done_callback(_done)
    _pool.submit(_prespeak, language, result.sentences, result.title)  # tapped words + "read to me" play instantly
    _start_questions(story, learner)
    return story


def _start_questions(story: Story, learner: Learner) -> None:
    """Questions for after the reading, written while the child reads (athena/questions.py).
    Saved with the story when ready, so every instance asks the same ones."""
    result = story.result
    if result.outcome in ("wordlist", "letters") or not result.sentences:
        return
    from athena.questions import n_for_age, questions_for

    # options are words; a picture only for a word this child can't read yet
    v = verifier_for(story.language, allowed(learner.units[story.language]))
    story.questions = _pool.submit(questions_for, story.language, result.title, result.sentences,
                                   n_for_age(learner.profile.get("age")), readable=lambda w: v.verify(w).ok)
    story.questions.add_done_callback(lambda _f: store.put_story(story, ("questions",)))


def _prespeak(language: str, sentences: list[str], title: str | None = None) -> None:
    """Synthesise the story's narration (sentences + word timings) and every word into the TTS
    cache, so "read to me" and word taps are instant (cheap; shared by all children)."""
    from athena.narration import narrate

    try:
        narrate(language, sentences, title)
    except Exception:  # noqa: BLE001 - built on demand instead
        log.warning("narration prebuild failed")
    for word in dict.fromkeys(tokens(language, " ".join(sentences))):
        try:
            tts.speak_word(language, word)
        except Exception:  # noqa: BLE001 - a tap will just synthesise it then
            log.warning("prespeak failed for %r", word)


# --- next story, prepared while the child looks at their result ---------------------

PREFETCH_TTL_S = 30 * 60
PREFETCH_WAIT_S = 5
_prefetch: dict[tuple[str, str], tuple[float, object]] = {}
_prefetch_lock = threading.Lock()


def _prefetch_next(learner: Learner, language: Language) -> None:
    """Called right after a reading updates mastery: compose the next story from the NEW state."""
    from athena.letters import MIN_STORY_WORDS
    from athena.lexicon import decodable_words

    if len(decodable_words(language, allowed(learner.units[language]))) < MIN_STORY_WORDS:
        return  # letter mode next: nothing to prepare
    key = (learner.id, language)
    with _prefetch_lock:
        if key in _prefetch:
            return
        _prefetch[key] = (
            time.time(),
            _pool.submit(_compose, learner, language, None, PREFETCH_ENGINE, PREFETCH_BUDGET_S),
        )


def _warm(learner: Learner, language: Language) -> str:
    """Make sure a story is ready before the child asks: the next shelf story for a demo child
    (instant, athena/shelf.py), else one composed in the background. One at a time per child
    and language. The prepared slot re-checks letters and level when the story is taken."""
    from athena import shelf
    from athena.letters import MIN_STORY_WORDS
    from athena.lexicon import decodable_words

    key = (learner.id, language)
    with _prefetch_lock:
        if key in _prefetch:
            return "ready"
    # a shelf story the child can't read with today's letters would be thrown away when taken, and
    # the "ready" tile would mean a full wait (2026-11-29: Sita's Nepali shelf, 0 of 4 readable)
    v = verifier_for(language, allowed(learner.units[language]), learner_names(learner, language))
    while (item := shelf.take(learner, language, _read_titles(learner, language))) is not None:
        if v.verify("\n".join([item[0].title, *item[0].sentences])).ok:
            break
    if item is not None:
        done: Future = Future()
        done.set_result(item)
        with _prefetch_lock:
            _prefetch.setdefault(key, (time.time(), done))
        return "shelf"
    if len(decodable_words(language, allowed(learner.units[language]))) < MIN_STORY_WORDS:
        return "letters"
    _prefetch_next(learner, language)
    return "composing"


warm_limit = RateLimit(per_ip=30, global_=200)


@app.post("/api/learners/{learner_id}/warm", dependencies=[Depends(warm_limit)])
def warm(learner_id: str) -> dict[str, str]:
    """Called when a child's home opens: have a story ready in each language they learn."""
    learner = store.get_learner(learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    langs = {"ne": ["ne"], "en": ["en"]}.get(learner.profile.get("languages", "both"), ["ne", "en"])
    return {lang: _warm(learner, lang) for lang in langs}


def _take_prefetched(learner: Learner, language: Language, theme: str | None = None):
    """The prepared story, if still valid for the child RIGHT NOW. The verifier re-checks it
    against current units and level: anything that changed since means compose afresh."""
    from athena.agents.planner import base_theme

    with _prefetch_lock:
        entry = _prefetch.get((learner.id, language))
        if entry and theme is not None:
            fut0 = entry[1]
            if not fut0.done() or fut0.exception() or base_theme(fut0.result()[0].plan.theme) != theme:
                return None  # child picked another story: keep the prepared one for later
        entry = _prefetch.pop((learner.id, language), None)
    if not entry:
        return None
    created, fut = entry
    if time.time() - created > PREFETCH_TTL_S:
        return None
    try:
        # Not ready yet: wait a little, then let the fast engine write a fresh story instead.
        result, image_future = fut.result(timeout=PREFETCH_WAIT_S)
    except Exception:  # noqa: BLE001 - compose afresh
        return None
    if base_theme(result.plan.theme) in learner.controls.get("avoid_themes", []):
        return None  # the parent has since asked to avoid this theme
    # the size it was written at must still be the size to write at (capped, not the stored size:
    # comparing with the stored one threw every prepared story away for capped children)
    if result.plan.level != effective_size(learner, language) or result.outcome == "wordlist":
        return None
    names = learner_names(learner, language)
    v = verifier_for(language, allowed(learner.units[language]), names)
    if not v.verify("\n".join([result.title, *result.sentences])).ok:
        log.info("prefetched story no longer readable for %s: discarded", learner.id)
        return None
    return result, image_future


MAX_AUDIO_BYTES = 8 * 1024 * 1024  # ~4 min of opus; a story read takes < 1 min
read_limit = RateLimit(per_ip=12, global_=60)


@app.post("/api/session/read", response_model=ReadOut, dependencies=[Depends(read_limit)])
def read_session(
    story_id: str = Form(...),
    duration_s: float = Form(..., gt=0, le=300),
    hints: bool = Form(True),
    paused: str = Form(""),
    audio: UploadFile = File(...),
) -> ReadOut:
    """Score one read-aloud. Audio stays in memory and is dropped after scoring (no retention).
    paused: word indices the live guide stayed on for 4 s or more ("3,7"), from the browser."""
    from athena.reteach import auto_target

    s = store.get_story(story_id)
    if not s:
        raise HTTPException(404, "story not found")
    data = audio.file.read(MAX_AUDIO_BYTES + 1)
    if not data:
        raise HTTPException(400, "empty audio")
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "recording too long")

    learner = store.get_learner(s.learner_id)
    names = learner_names(learner, s.language) if learner else frozenset()
    reference = " ".join(s.result.sentences)
    phrases = sorted(set(tokens(s.language, reference)))

    t = stt.transcribe(s.language, data, audio.content_type or "audio/webm", phrases, hints=hints)
    del data  # no audio retention beyond this request
    a = assess(s.language, reference, t.text, duration_s, allowed_words=names)
    s.readings.append(a)
    stopped = {int(x) for x in paused.split(",") if x.strip().isdigit() and int(x) < len(a.words)}
    discount_hesitant(s.language, a, stopped, names)  # slow-but-right: no mastery credit (neutral)
    store.put_story(s, ("readings",))  # close may land on another instance
    store.history.append(
        s.learner_id,
        {
            "type": "reading",
            "story_id": s.id,
            "at": time.time(),
            "transcript": t.text,  # what STT heard; the audio itself is never kept
            "engine": t.engine,
            "wcpm": a.wcpm,
            "words_correct": a.words_correct,
            "words": [w.__dict__ for w in a.words],
            "insertions": [i.__dict__ for i in a.insertions],
            "paused": sorted(stopped),
        },
    )

    return ReadOut(
        story_id=s.id,
        transcript=t.text,
        engine=t.engine,
        stt_ms=t.latency_ms,
        words=[WordOut(**w.__dict__) for w in a.words],
        insertions=[InsertionOut(**i.__dict__) for i in a.insertions],
        words_correct=a.words_correct,
        wcpm=a.wcpm,
        unit_errors=a.unit_errors,
        unit_correct=a.unit_correct,
        reteach=auto_target([w.__dict__ for w in a.words], stopped),
    )


def _used_today(learner: Learner) -> int:
    """Reading + maths minutes today (the parent's limit covers both)."""
    from athena.dashboard import _same_day
    from athena.maths_progress import maths_seconds_today

    now = time.time()
    open_started = [s.created_at for s in store.open_stories(learner.id)]
    maths_s = maths_seconds_today(store.history.maths(learner.id), now, _same_day)
    return used_minutes_today(learner.sessions, open_started, now) + round(maths_s / 60)


@app.post("/api/session/close", response_model=CloseOut)
def close_session(req: CloseRequest) -> CloseOut:
    """Apply the latest reading of a story to the learner's mastery (PLAN §5). Once per story."""
    s = store.get_story(req.story_id)
    if not s:
        raise HTTPException(404, "story not found")
    learner = store.get_learner(s.learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    if s.changes is not None:
        raise HTTPException(409, "session already closed")
    if not s.readings:
        raise HTTPException(400, "no reading to score yet")
    if not store.claim_close(s):  # a second "done", on any instance: the reading counts once
        raise HTTPException(409, "session already closed")
    try:
        return _close(s, learner)
    except Exception:
        store.release_close(s)
        raise


def _close(s: Story, learner: Learner) -> CloseOut:
    a = s.readings[-1]
    lang, units = s.language, learner.units[s.language]
    stage_before = stage_out(lang, units)
    changes = apply_session(units, a.unit_correct, a.unit_errors)

    accuracy = a.words_correct / len(a.words) if a.words else 0.0
    history = learner.history[lang]
    history.append(accuracy)
    level_before = learner.level[lang]
    # a fluent reading (fast as the first speed stop on the quest) can move up after one session
    from athena.quest import SPEED

    fluent = bool(a.wcpm) and a.wcpm >= SPEED.get(lang, SPEED["en"])[0]
    learner.level[lang] = next_level(level_before, history, fluent, [ok for _, ok in learner.understood.get(lang, [])])

    # Ready for more? Introduce the unseen units that unlock the most words.
    if should_introduce(units, history):
        practicing = sum(u.state == "practicing" for u in units.values())
        for sig in next_units(lang, units, k=MAX_PRACTICING - practicing):
            units[sig] = UnitState("practicing", streak=0, seen=0)
            changes.append(Change(sig, "unseen", "practicing"))

    s.changes = changes
    store.put_story(s, ("changes",))
    learner.sessions.append(
        {
            "at": time.time(),
            "started": s.created_at,
            "lang": lang,
            "title": s.result.title,
            "accuracy": round(accuracy, 3),
            "wcpm": a.wcpm,
            "words": len(a.words),
            "changes": [[c.unit, c.before, c.after] for c in changes],
        }
    )
    store.save()
    store.history.append(
        learner.id,
        {
            "type": "close",
            "story_id": s.id,
            "at": time.time(),
            "accuracy": round(accuracy, 3),
            "level_before": level_before,
            "level_after": learner.level[lang],
            "changes": [[c.unit, c.before, c.after] for c in changes],
        },
    )
    _warm(learner, lang)  # next story: off the shelf for a demo child, else written while the child looks at this result
    return CloseOut(
        story_id=s.id,
        accuracy=round(accuracy, 2),
        level_before=level_before,
        level_after=learner.level[lang],
        stage_before=stage_before,
        stage_after=stage_out(lang, units),
        changes=[ChangeOut(unit=c.unit, before=c.before, after=c.after) for c in changes],
        learner=learner_out(learner),
    )


# Fixed praise phrases (never free text to TTS). Child is addressed with the familiar
# तिमी forms (पढ्यौ), which is right for a child. Tier by accuracy of the reading.
PRAISE = {
    "ne": {"great": "धेरै राम्रो पढ्यौ!", "good": "राम्रो पढ्यौ! अझ अभ्यास गरौँ।", "try": "राम्रो प्रयास! सँगै फेरि पढौँ।"},
    "en": {"great": "Great reading!", "good": "Good reading! Let's practise a little more.", "try": "Good try! Let's read it together again."},
}


# Fixed spoken instructions for children who cannot read them yet (athena/phrases.py;
# shipped by scripts/warm_sounds.py).
PHRASES = phrases.CHILD


def _spoken(request: Request, language: str, text: str, cache: str = "public") -> Response:
    """The line, spoken. The URL names a key, not the words, so a reworded line keeps its URL:
    the ETag is the words, and no-cache makes the browser ask again (a 304 when unchanged)."""
    etag = '"' + hashlib.sha256(f"{language}:{text}".encode()).hexdigest()[:24] + '"'
    headers = {"Cache-Control": f"{cache}, no-cache", "ETag": etag}
    if etag in request.headers.get("if-none-match", ""):
        return Response(status_code=304, headers=headers)
    return Response(tts.speak_word(language, text), media_type="audio/wav", headers=headers)


@app.get("/api/phrase/{language}/{key}")
def phrase_audio(request: Request, language: Language, key: str, n: int | None = None) -> Response:
    """A fixed instruction, spoken. Only lines from the fixed table (no open voice service);
    numbered lines take n in a small range (level_up 1-10, my_answer 0-40)."""
    if key in phrases.NUMBERED:
        lo, hi, line = phrases.NUMBERED[key]
        if n is None or not lo <= n <= hi:
            raise HTTPException(422, f"{key} needs n between {lo} and {hi}")
        return _spoken(request, language, line(language, n))
    if key not in PHRASES[language]:
        raise HTTPException(404, "no such phrase")
    return _spoken(request, language, PHRASES[language][key])


learner_phrase_limit = RateLimit(per_ip=20, global_=100)  # each new name is one TTS call


@app.get("/api/learners/{learner_id}/phrase/{language}/{key}", dependencies=[Depends(learner_phrase_limit)])
def learner_phrase_audio(request: Request, learner_id: str, language: Language, key: str) -> Response:
    """A fixed line with this child's own name or reading buddy ("Hi Sita! Ready to read?"),
    filled from their profile, never from the request. Private: it holds the child's name."""
    learner = store.get_learner(learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    ne_buddy, en_buddy = buddy(learner.profile)
    text = phrases.for_learner(language, key, learner.name.get(language) or learner.name.get("en", ""),
                               ne_buddy if language == "ne" else en_buddy)
    if text is None:
        raise HTTPException(404, "no such phrase")
    return _spoken(request, language, text, cache="private")


@app.get("/api/praise/{language}/{tier}")
def praise_audio(language: Language, tier: Literal["great", "good", "try"]) -> Response:
    """Spoken encouragement after a reading. Fixed phrases only; cached after first use."""
    return Response(tts.speak_word(language, PRAISE[language][tier]), media_type="audio/wav",
                    headers={"Cache-Control": "public, max-age=604800"})


class SettingsIn(BaseModel):
    daily_minutes: int = Field(ge=0, le=240)  # 0 = no limit; the parent can type their own


class SummaryOut(BaseModel):
    days: int
    stories: int
    words_read: int
    mean_accuracy: float | None
    mean_wcpm: float | None
    mastered: list[str]
    introduced: list[str]
    struggling: list[str]
    per_day: list[int]


class DashboardOut(BaseModel):
    learner: LearnerOut
    week: dict[str, SummaryOut]  # per language
    used_today: int
    daily_minutes: int
    practicing: dict[str, list[str]]
    recent: list[dict]  # last sessions, newest first


class AvatarIn(BaseModel):
    avatar: AvatarId


@app.put("/api/learners/{learner_id}/avatar", response_model=LearnerOut)
def set_avatar(learner_id: str, req: AvatarIn) -> LearnerOut:
    """Change the child's picture (fixed choices only)."""
    learner = store.get_learner(learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    learner.avatar = req.avatar
    store.save()
    return learner_out(learner)


class ControlsIn(BaseModel):
    """Fixed choices only: theme texts must come from the planner's list."""

    maths: bool = True
    teach: bool = True
    pictures: bool = True
    avoid_themes: list[str] = Field(default_factory=list, max_length=20)

    @field_validator("avoid_themes")
    @classmethod
    def _known(cls, v: list[str]) -> list[str]:
        from athena.agents.planner import THEMES

        known = {t.text for t in THEMES}
        if any(x not in known for x in v):
            raise ValueError("unknown theme")
        return sorted(set(v))


class ThemeOptionOut(BaseModel):
    theme: str
    label_ne: str
    label_en: str


@app.get("/api/themes", response_model=list[ThemeOptionOut])
def theme_options() -> list[ThemeOptionOut]:
    """The fixed theme list, for the parent's "themes to avoid" control."""
    from athena.agents.planner import THEMES, tile_for

    return [ThemeOptionOut(theme=t.text, label_ne=tile_for(t)[0], label_en=tile_for(t)[1]) for t in THEMES]


@app.put("/api/learners/{learner_id}/controls", response_model=LearnerOut)
def set_controls(learner_id: str, req: ControlsIn) -> LearnerOut:
    learner = store.get_learner(learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    learner.controls = req.model_dump()
    _prefetch.pop((learner.id, "ne"), None)  # a prepared story may use a now-avoided theme or picture
    _prefetch.pop((learner.id, "en"), None)
    store.save()
    return learner_out(learner)


class ProfileIn(BaseModel):
    """The onboarding answers, changed later by the grown-up. Only the fields sent change;
    fixed choices only (they reach the model prompt), names validated like at onboarding."""

    name_ne: str | None = Field(default=None, min_length=1, max_length=20)
    name_en: str | None = Field(default=None, min_length=1, max_length=20, pattern=EN_NAME)
    gender: GenderId | None = None
    age: AgeId | None = None
    languages: LanguagesId | None = None
    favorite_animal: AnimalId | None = None
    favorite_food: FoodId | None = None
    activity: ActivityId | None = None
    setting: SettingId | None = None
    friends: list[FriendIn] | None = Field(default=None, max_length=3)

    @field_validator("name_ne")
    @classmethod
    def _ne(cls, v: str | None) -> str | None:
        return None if v is None else devanagari_name(v)


PROFILE_KEYS = ("gender", "age", "languages", "favorite_animal", "favorite_food", "activity", "setting")


@app.put("/api/learners/{learner_id}/profile", response_model=LearnerOut)
def set_profile(learner_id: str, req: ProfileIn) -> LearnerOut:
    learner = store.get_learner(learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    sent = req.model_fields_set
    if "name_ne" in sent and req.name_ne:
        learner.name = {**learner.name, "ne": req.name_ne}
    if "name_en" in sent and req.name_en:
        learner.name = {**learner.name, "en": req.name_en.strip()}
    for key in PROFILE_KEYS:
        if key in sent and (value := getattr(req, key)) is not None:
            learner.profile = {**learner.profile, key: value}
    if "friends" in sent and req.friends is not None:
        learner.friends = [f.stored() for f in req.friends]
    # a prepared story may carry the old name, favourite or friends
    _prefetch.pop((learner.id, "ne"), None)
    _prefetch.pop((learner.id, "en"), None)
    store.save()
    return learner_out(learner)


@app.put("/api/learners/{learner_id}/settings", response_model=LearnerOut)
def set_settings(learner_id: str, req: SettingsIn) -> LearnerOut:
    learner = store.get_learner(learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    learner.settings["daily_minutes"] = req.daily_minutes
    store.save()
    return learner_out(learner)


@app.get("/api/learners/{learner_id}/dashboard", response_model=DashboardOut)
def dashboard(learner_id: str) -> DashboardOut:
    learner = store.get_learner(learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    now = time.time()
    return DashboardOut(
        learner=learner_out(learner),
        week={lang: SummaryOut(**summarize(learner.sessions, now, 7, lang).__dict__) for lang in ("ne", "en")},
        used_today=_used_today(learner),
        daily_minutes=learner.settings.get("daily_minutes", 0),
        practicing={lang: practice_targets(u) for lang, u in learner.units.items()},
        recent=list(reversed(learner.sessions[-8:])),
    )


class ActivitiesOut(BaseModel):
    language: Language
    practicing: list[str]
    practice_words: list[str]  # readable now, verified in code
    activities: list[dict]  # title_ne/en, how_ne/en, child_words (verified)


coach_limit = RateLimit(per_ip=10, global_=60)


@app.get("/api/learners/{learner_id}/activities/{language}", response_model=ActivitiesOut, dependencies=[Depends(coach_limit)])
def home_activities(learner_id: str, language: Language) -> ActivitiesOut:
    from athena.agents import coach
    from athena.profile import ANIMALS, FOODS

    learner = store.get_learner(learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    units = learner.units[language]
    practicing = practice_targets(units) or [u for u, st in units.items() if st.state == "practicing"]
    pr = learner.profile
    interests = ", ".join(
        x for x in (ANIMALS.get(pr.get("favorite_animal", ""), ("",))[0], FOODS.get(pr.get("favorite_food", ""), ("",))[0]) if x
    ) or "animals and food"
    acts, words = coach.activities(learner.id, language, learner.name, allowed(units), practicing, interests,
                                   learner.profile.get("gender", "unspecified"))
    return ActivitiesOut(language=language, practicing=practicing, practice_words=words, activities=acts)


class HistoryItemOut(BaseModel):
    story_id: str
    at: float
    lang: Language
    title: str
    image_url: str | None
    read: bool
    accuracy: float | None


class HistoryStoryOut(BaseModel):
    story_id: str
    at: float
    lang: Language
    title: str
    theme: str
    level: int
    outcome: str
    sentences: list[str]
    display: list[list[DisplayWord]]
    image_url: str | None
    attempts: list[dict]
    readings: list[dict]  # each: transcript, wcpm, words (per-word outcomes), insertions
    close: dict | None
    reteach: list[dict]  # each retry from the re-teach card: word, ways used, read right or not
    why: dict[str, list[str]]  # "why this story", plain lines in en and ne (athena/why.py)


@app.get("/api/learners/{learner_id}/stories", response_model=list[HistoryItemOut])
def learner_stories(learner_id: str) -> list[HistoryItemOut]:
    """Every story this child got, newest first: the parent-reviewable log."""
    if not store.get_learner(learner_id):
        raise HTTPException(404, "learner not found")
    shown = pictures_on(learner_id)
    return [
        HistoryItemOut(
            story_id=r["story_id"],
            at=r["at"],
            lang=r["lang"],
            title=r.get("title", ""),
            image_url=_media_url(r.get("image_id"), shown),
            read=bool(r["readings"]),
            accuracy=r["close"]["accuracy"] if r.get("close") else None,
        )
        for r in store.history.stories(learner_id)
    ]


@app.get("/api/learners/{learner_id}/stories/{story_id}", response_model=HistoryStoryOut)
def learner_story(learner_id: str, story_id: str) -> HistoryStoryOut:
    from athena.why import explain

    learner = store.get_learner(learner_id)
    r = store.history.story(learner_id, story_id) if learner else None
    if not r:
        raise HTTPException(404, "story not found")
    return HistoryStoryOut(
        story_id=r["story_id"],
        at=r["at"],
        lang=r["lang"],
        title=r.get("title", ""),
        theme=r.get("theme", ""),
        level=r.get("level", 1),
        outcome=r.get("outcome", ""),
        sentences=r.get("sentences", []),
        display=display_words(r["lang"], r.get("sentences", [])),
        image_url=_media_url(r.get("image_id"), pictures_on(learner_id)),
        attempts=r.get("attempts", []),
        readings=r["readings"],
        close=r.get("close"),
        reteach=r.get("reteach", []),
        why=explain(r, learner.name, learner.profile),
    )


letters_limit = RateLimit(per_ip=40, global_=200)


class LetterCheckIn(BaseModel):
    language: Language
    results: dict[str, bool]  # unit -> said it (adult marks, like the card check)


@app.post("/api/learners/{learner_id}/letters/close", response_model=CloseOut)
def close_letters(learner_id: str, req: LetterCheckIn) -> CloseOut:
    """Letter-mode session: the same mastery rule as a story reading, so pre-readers progress
    into stories. A letter not yet said counts as one error (resets the streak, no demotion)."""
    learner = store.get_learner(learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    lang, units = req.language, learner.units[req.language]
    if not req.results or any(not re.fullmatch(r"[cmkgw]:[^\s/]{1,8}", u) for u in req.results):
        raise HTTPException(400, "results must be unit signatures")
    if len(req.results) > 50 or any(u not in units for u in req.results):
        raise HTTPException(400, "results must be this child's letters")
    correct = {u: 1 for u, ok in req.results.items() if ok}
    errors = {u: 1 for u, ok in req.results.items() if not ok}
    stage_before = stage_out(lang, units)
    changes = apply_session(units, correct, errors)
    accuracy = len(correct) / len(req.results)
    learner.history[lang].append(accuracy)
    if should_introduce(units, learner.history[lang]):
        practicing = sum(u.state == "practicing" for u in units.values())
        for sig in next_units(lang, units, k=MAX_PRACTICING - practicing):
            units[sig] = UnitState("practicing", streak=0, seen=0)
            changes.append(Change(sig, "unseen", "practicing"))
    _prefetch_next(learner, lang)  # if this session crossed into stories, the first one is ready
    learner.sessions.append(
        {"at": time.time(), "started": time.time() - 60, "lang": lang, "title": "letters", "accuracy": round(accuracy, 3),
         "wcpm": 0.0, "words": 0, "changes": [[c.unit, c.before, c.after] for c in changes]}
    )
    store.save()
    return CloseOut(
        story_id="", accuracy=round(accuracy, 2), level_before=learner.level[lang], level_after=learner.level[lang],
        stage_before=stage_before, stage_after=stage_out(lang, units),
        changes=[ChangeOut(unit=c.unit, before=c.before, after=c.after) for c in changes], learner=learner_out(learner),
    )


@app.get("/api/letters/{language}/{unit}/audio", dependencies=[Depends(letters_limit)])
def letter_audio(language: Language, unit: str) -> Response:
    """Say a letter the way a teacher does: "d for dog", "क, कमलको क" (tts.unit_phrase). The
    text comes from the server's own example list for a valid unit, never from the client."""
    if not re.fullmatch(r"[cmkgw]:[^\s/]{1,8}", unit):
        raise HTTPException(404, "unknown unit")
    phrase = tts.unit_phrase(language, unit)
    return Response(tts.speak_word(language, phrase), media_type="audio/wav", headers={"Cache-Control": "public, max-age=604800"})


class GroupOut(BaseModel):
    name: str
    total: int
    mastered: int
    practicing: list[str]
    status: str


class PatternOut(BaseModel):
    kind: str
    count: int
    examples: list[list[str]]
    label_en: str
    label_ne: str


class PaceOut(BaseModel):
    sessions_14d: int
    mastered_14d: int
    wcpm_first: float | None
    wcpm_last: float | None
    trend: str


class InsightsOut(BaseModel):
    language: Language
    groups: list[GroupOut]
    patterns: list[PatternOut]
    pace: PaceOut
    helps_most: dict | None = None  # {"style", "worked", "tries"}: re-teach way that works best
    teach_cat: dict | None = None  # {"rounds", "mistakes", "caught", "missed_kinds"}: teach the cat


def _insights(learner: Learner, language: Language) -> InsightsOut:
    from athena.insights import error_patterns, pace, skill_groups
    from athena.reteach import best_style
    from athena.teach import teach_summary

    readings = [r for st in store.history.stories(learner.id) if st["lang"] == language for r in st["readings"]]
    return InsightsOut(
        language=language,
        groups=[GroupOut(**g.__dict__) for g in skill_groups(language, learner.units[language])],
        patterns=[PatternOut(**{**p.__dict__, "examples": [list(e) for e in p.examples]}) for p in error_patterns(language, readings)],
        pace=PaceOut(**pace(language, learner.sessions, time.time()).__dict__),
        helps_most=best_style(_reteach_events(learner.id, language)),
        teach_cat=teach_summary(store.history.events(learner.id), language),
    )


@app.get("/api/learners/{learner_id}/insights/{language}", response_model=InsightsOut)
def learner_insights(learner_id: str, language: Language) -> InsightsOut:
    """Strengths and gaps by skill group, error patterns, pace: computed in code."""
    learner = store.get_learner(learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    return _insights(learner, language)


@app.get("/api/learners/{learner_id}/summary/{language}", dependencies=[Depends(coach_limit)])
def learner_summary(learner_id: str, language: Language) -> dict:
    """A short parent note (ne + en). The model phrases the computed facts; it adds nothing."""
    from athena.agents import coach

    learner = store.get_learner(learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    ins = _insights(learner, language)
    facts = {
        "strong": [g.name for g in ins.groups if g.status == "strong"],
        "learning": [{"group": g.name, "practising": g.practicing} for g in ins.groups if g.status == "learning"],
        "not_started": [g.name for g in ins.groups if g.status == "not_started"],
        "mistake_patterns": [{"what": p.label_en, "times": p.count} for p in ins.patterns],
        "last_14_days": ins.pace.model_dump(),
    }
    version = len([x for x in learner.sessions if x["lang"] == language])
    return coach.summary(learner.id, language, learner.name, facts, version, learner.profile.get("gender", "unspecified"))


class NarrationWord(BaseModel):
    index: int
    start: float
    end: float


class NarrationSentence(BaseModel):
    text: str
    audio_url: str
    words: list[NarrationWord]


narrate_limit = RateLimit(per_ip=20, global_=100)


@app.get("/api/stories/{story_id}/narration", response_model=list[NarrationSentence], dependencies=[Depends(narrate_limit)])
def story_narration(story_id: str) -> list[NarrationSentence]:
    """"Read to me": the story read aloud per sentence, with word timings for karaoke."""
    from athena.narration import narrate

    s = store.get_story(story_id)
    if not s:
        raise HTTPException(404, "story not found")
    try:
        parts = narrate(s.language, s.result.sentences, s.result.title)
    except Exception:  # noqa: BLE001
        log.exception("narration failed")
        raise HTTPException(503, "reading aloud is not available right now") from None
    return [
        NarrationSentence(text=p["text"], audio_url=f"/api/narration/{p['audio_key']}", words=p["words"]) for p in parts
    ]


narrate_part_limit = RateLimit(per_ip=120, global_=600)  # one call per sentence, a story at a time


@app.get("/api/stories/{story_id}/narration/{i}", response_model=NarrationSentence,
         dependencies=[Depends(narrate_part_limit)])
def story_narration_part(story_id: str, i: int) -> NarrationSentence:
    """One part of "read to me" (0 = what the story is about): the app starts reading as soon as
    the first part is ready and fetches the next while one plays. Parts: the sentences, plus one
    first if the story has a title."""
    from athena.narration import narrate_part

    s = store.get_story(story_id)
    if not s:
        raise HTTPException(404, "story not found")
    try:
        p = narrate_part(s.language, s.result.sentences, s.result.title, i)
    except IndexError:
        raise HTTPException(404, "no such part") from None
    except Exception:  # noqa: BLE001
        log.exception("narration failed")
        raise HTTPException(503, "reading aloud is not available right now") from None
    return NarrationSentence(text=p["text"], audio_url=f"/api/narration/{p['audio_key']}", words=p["words"])


@app.get("/api/narration/{key}")
def narration_audio(key: str) -> Response:
    from athena.narration import audio_path

    if not re.fullmatch(r"[0-9a-f]{24}", key):
        raise HTTPException(404, "not found")
    path = audio_path(key)
    if not path:
        raise HTTPException(404, "not found")
    return Response(path.read_bytes(), media_type="audio/wav", headers={"Cache-Control": "public, max-age=604800, immutable"})


class ChoiceOut(BaseModel):
    theme: str
    label_ne: str
    label_en: str
    picture_url: str
    ready: bool  # the prepared next story: picking it is instant


@app.get("/api/learners/{learner_id}/choices/{language}", response_model=list[ChoiceOut])
def story_choices(learner_id: str, language: Language) -> list[ChoiceOut]:
    """Three stories the child can pick from, all readable for them. The prepared next story
    (if any) is always one of them. Empty in letter mode."""
    import random as _random

    from athena.agents.planner import base_theme, readable_themes, tile_for
    from athena.letters import MIN_STORY_WORDS
    from athena.lexicon import decodable_words

    learner = store.get_learner(learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    units = allowed(learner.units[language])
    if len(decodable_words(language, units)) < MIN_STORY_WORDS:
        return []
    personal = personal_themes(learner.profile.get("favorite_animal"), learner.profile.get("favorite_food"),
                        learner.profile.get("activity"))
    avoid = set(learner.controls.get("avoid_themes", []))
    themes = [t for t in readable_themes(language, units, personal) if t.text not in avoid]
    ready_text = None
    entry = _prefetch.get((learner.id, language))
    if entry and entry[1].done() and not entry[1].exception():
        ready_text = base_theme(entry[1].result()[0].plan.theme)
    first = [t for t in themes if t.text == ready_text]
    rest = [t for t in themes if t.text != ready_text]
    rng = _random.Random()
    personal_rest = [t for t in rest if t in personal]
    others = [t for t in rest if t not in personal]
    rng.shuffle(personal_rest)
    rng.shuffle(others)
    picked = (first + personal_rest[:1] + others)[:3]  # ready one, a favourite, then variety
    out = []
    for t in picked:
        ne, en, noun = tile_for(t)
        out.append(ChoiceOut(theme=t.text, label_ne=ne, label_en=en, picture_url=f"/api/pictures/ne/{noun}", ready=t.text == ready_text))
    return out


# --- maths: word problems the child can read; code picks numbers and checks answers ------

class MathsStart(BaseModel):
    learner_id: str
    language: Language


class MathsOut(BaseModel):
    id: str
    language: Language
    sentences: list[str]
    display: list[list[DisplayWord]]
    a: int
    b: int
    op: str
    picture_url: str | None  # what is counted, shown as a groups of pictures
    choices: list[int]  # answer tiles (the answer is among them; the server keeps which)
    source: str
    cat_answer: int | None = None  # teach the cat: the cat answers first, the child checks it
    buddy_picture: str | None = None  # who answers first (the child's reading buddy)


class MathsAnswer(BaseModel):
    answer: int = Field(ge=0, le=100)


class MathsResult(BaseModel):
    correct: bool
    tries: int
    answer: int | None  # revealed when found, or after 2 tries ("let's count together")
    level_change: Literal["up", "down"] | None = None  # maths level moved after this problem


class MathsJudge(BaseModel):
    cat_right: bool  # the child's verdict on the cat's answer


class MathsJudgeOut(BaseModel):
    judged_right: bool  # the child's verdict matches the truth
    cat_was_right: bool
    result: MathsResult | None  # when the cat was right and the child agreed: solved


_maths: dict[str, dict] = {}  # open problems; rebuilt from history after a restart
_maths_lock = threading.Lock()
MATHS_KEEP_S = 2 * 3600  # open problems older than this are dropped from memory
maths_limit = RateLimit(per_ip=10, global_=60)


_maths_next: dict[tuple[str, str], tuple[int, object]] = {}  # (learner, lang) -> (level, Future[Problem])


def _maths_level(learner: Learner, language: Language) -> int:
    return learner.maths.setdefault(language, {"level": 1, "recent": []})["level"]


def _maths_plan(learner: Learner, language: Language):
    units = learner.units[language]
    return plan(language, allowed(units), learner.name[language], level=_maths_level(learner, language),
                child_gender=learner.profile.get("gender", "unspecified"))


def _maths_prefer(learner: Learner, language: Language) -> tuple[str, ...]:
    """The child's favourite animal and food, as countable words in this language."""
    from athena.profile import ANIMALS, FOODS

    words: list[str] = []
    for key, table in (("favorite_animal", ANIMALS), ("favorite_food", FOODS)):
        if fav := table.get(learner.profile.get(key, "")):
            words += fav[1] if language == "ne" else fav[2]
    return tuple(words)


def _maths_get(pid: str) -> dict | None:
    """An open problem. The problem itself from memory, else from its history event (Cloud Run
    may have restarted, or shown it on another instance). Tries and solved come from its answer
    events too, so answers given on any instance count: memory alone can be behind."""
    from athena.maths import Problem

    learner_id = pid.rsplit("-", 1)[0]
    if "-" not in pid or not store.get_learner(learner_id):
        return None  # unknown, or another family's problem: not found
    events = store.history.round_events(learner_id, pid)
    m = _maths.get(pid)
    if m is None:
        r = next((e for e in events if e.get("type") == "maths"), None)
        if not r:
            return None
        prob = Problem(r["lang"], r["a"], r["b"], r["op"], noun="", sentences=r["sentences"], source=r["source"])
        m = {"learner": learner_id, "problem": prob, "tries": 0, "solved": False, "at": r["at"],
             "cat": r.get("cat_answer")}
        with _maths_lock:
            m = _maths.setdefault(pid, m)
    answers = [e for e in events if e.get("type") == "maths_answer"]
    m["tries"] = max(m["tries"], len(answers))
    m["solved"] = m["solved"] or any(e.get("correct") for e in answers)
    return m


@app.post("/api/maths/start", response_model=MathsOut, dependencies=[Depends(maths_limit)])
def maths_start(req: MathsStart) -> MathsOut:
    """A problem now: the one prepared in the background if ready, else an instant code-built
    one. Then the next model-written problem is prepared while the child solves this one."""
    import random as _random
    import uuid as _uuid

    from athena.maths import make_problem, picture_noun, quick_problem

    learner = store.get_learner(req.learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    if not learner.controls.get("maths", True):
        raise HTTPException(403, "maths_off")
    limit = learner.settings.get("daily_minutes", 0)
    if limit and _used_today(learner) >= limit:
        raise HTTPException(403, "daily_limit")  # same friendly stop as stories
    key, level = (learner.id, req.language), _maths_level(learner, req.language)
    prob = None
    entry = _maths_next.pop(key, None)
    if entry and entry[0] == level and entry[1].done() and not entry[1].exception():
        prob = entry[1].result()
    if prob is None:
        prefer = _maths_prefer(learner, req.language)
        prob = quick_problem(_maths_plan(learner, req.language), prefer=prefer) or make_problem(
            _maths_plan(learner, req.language), prefer=prefer)
    _maths_next[key] = (level, _pool.submit(make_problem, _maths_plan(learner, req.language), None,
                                            _maths_prefer(learner, req.language)))

    pid = f"{learner.id}-{_uuid.uuid4().hex[:12]}"
    rng = _random.Random()
    from athena.maths_progress import summarize_maths
    from athena.teach import CAT_EVERY, cat_answer

    done = store.history.maths(learner.id)
    n_lang = sum(1 for r in done if r["lang"] == req.language)
    cat = None
    if learner.controls.get("teach", True) and n_lang % CAT_EVERY == CAT_EVERY - 1:  # every 4th: the cat answers first
        mistakes = summarize_maths(done, req.language, time.time())["mistakes"]
        cat = cat_answer(prob.a, prob.b, prob.op, mistakes, n_lang // CAT_EVERY, rng)
    choices = {prob.answer}
    if prob.op == "×":  # the likely slips: added instead, one group too many / too few
        for x in (prob.a + prob.b, prob.answer - prob.b, prob.answer + prob.b):
            if len(choices) < 4 and x > 0:
                choices.add(x)
    while len(choices) < 4:
        choices.add(max(0, prob.answer + rng.choice([-2, -1, 1, 2, 3])))
    now = time.time()
    with _maths_lock:
        for old in [k for k, v in _maths.items() if now - v["at"] > MATHS_KEEP_S]:
            del _maths[old]
        _maths[pid] = {"learner": learner.id, "problem": prob, "tries": 0, "solved": False, "at": now, "cat": cat}
    store.history.append(learner.id, {"type": "maths", "story_id": pid, "at": now, "lang": req.language,
                                      "sentences": prob.sentences, "a": prob.a, "b": prob.b, "op": prob.op,
                                      "source": prob.source, "level": level, "cat_answer": cat})
    noun = picture_noun(req.language, prob.noun)
    return MathsOut(
        id=pid, language=req.language, sentences=prob.sentences, display=display_words(req.language, prob.sentences),
        a=prob.a, b=prob.b, op=prob.op, picture_url=f"/api/pictures/ne/{noun}" if noun else None,
        choices=sorted(choices), source=prob.source, cat_answer=cat,
        buddy_picture=f"/api/pictures/ne/{buddy(learner.profile)[0]}",
    )


@app.post("/api/maths/{pid}/answer", response_model=MathsResult)
def maths_answer(pid: str, req: MathsAnswer) -> MathsResult:
    m = _maths_get(pid)
    if not m:
        raise HTTPException(404, "problem not found")
    return _maths_record(pid, m, req.answer)


@app.post("/api/maths/{pid}/judge", response_model=MathsJudgeOut)
def maths_judge(pid: str, req: MathsJudge) -> MathsJudgeOut:
    """Teach the cat: the child says whether the cat's answer is right. Agreeing with a right
    cat solves the problem (it is the child's own check); otherwise the child shows the answer."""
    m = _maths_get(pid)
    if not m or m.get("cat") is None:
        raise HTTPException(404, "no cat answer for this problem")
    truth = m["cat"] == m["problem"].answer
    store.history.append(m["learner"], {"type": "maths_judge", "story_id": pid, "at": time.time(),
                                        "cat_answer": m["cat"], "said_right": req.cat_right, "judged_right": req.cat_right == truth})
    result = _maths_record(pid, m, m["cat"]) if truth and req.cat_right and not m["solved"] else None
    return MathsJudgeOut(judged_right=req.cat_right == truth, cat_was_right=truth, result=result)


def _maths_record(pid: str, m: dict, answer: int) -> MathsResult:
    from athena.maths_progress import next_maths_level

    req = MathsAnswer(answer=answer)
    m["tries"] += 1
    correct = req.answer == m["problem"].answer  # code decides
    if correct:
        m["solved"] = True
    now = time.time()
    secs = round(now - m["at"], 1)  # from showing the problem (reading it included)
    store.history.append(m["learner"], {"type": "maths_answer", "story_id": pid, "at": now,
                                        "answer": req.answer, "correct": correct, "try": m["tries"], "secs": secs})
    change = None
    learner = store.get_learner(m["learner"])
    # the level follows first tries only; claimed, so it counts once whichever instance(s) answered
    if learner and m["tries"] == 1 and store.claim_first_try(pid):
        from athena.maths_progress import first_try_result

        lang = m["problem"].language
        state = learner.maths.setdefault(lang, {"level": 1, "recent": []})
        # right but slow -> None: neither a step up nor a miss (athena/maths_progress.py)
        state["recent"] = (state["recent"] + [first_try_result(correct, secs, state["level"])])[-10:]
        new = next_maths_level(state["level"], state["recent"])
        if new != state["level"]:
            change = "up" if new > state["level"] else "down"
            state["level"], state["recent"] = new, []
            _maths_next.pop((learner.id, lang), None)  # prepared at the old level
        store.save()
    reveal = correct or m["tries"] >= 2
    return MathsResult(correct=correct, tries=m["tries"], answer=m["problem"].answer if reveal else None,
                       level_change=change)


@app.get("/api/maths/{pid}/audio", dependencies=[Depends(narrate_limit)])
def maths_audio(pid: str) -> Response:
    """The problem read aloud (its own text only; cached)."""
    m = _maths_get(pid)
    if not m:
        raise HTTPException(404, "problem not found")
    prob = m["problem"]
    return Response(tts.speak_word(prob.language, " ".join(prob.sentences)), media_type="audio/wav",
                    headers={"Cache-Control": "public, max-age=86400"})


class MathsWeekOut(BaseModel):
    problems: int
    answered: int
    solved: int
    first_try: float | None
    per_day: list[int]


class MathsOpOut(BaseModel):
    problems: int
    first_try: float | None


class MathsProblemOut(BaseModel):
    id: str
    at: float
    sentences: list[str]
    a: int
    b: int
    op: str
    answer: int
    answers: list[int]  # what the child tapped, in order
    solved: bool
    first_try: bool
    secs: float | None = None  # time to the first tap


class MathsProgressOut(BaseModel):
    lang: Language
    level: int  # maths level 1-6 (athena.maths.LEVELS)
    total: int
    week: MathsWeekOut
    all_first_try: float | None
    by_op: dict[str, MathsOpOut]  # "+" / "-" / "×"
    struggling: list[str]  # ops with a low first-try rate
    mistakes: dict[str, int]  # off_by_one, wrong_operation, one_group_off
    largest_solved: int | None
    cat_checks: dict[str, int]  # teach the cat: {"judged", "right"}
    recent: list[MathsProblemOut]


@app.get("/api/learners/{learner_id}/maths/{language}", response_model=MathsProgressOut)
def learner_maths(learner_id: str, language: Language) -> MathsProgressOut:
    """Maths progress for the parent and teacher views. Computed from the child's taps."""
    from athena.maths_progress import summarize_maths

    learner = store.get_learner(learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    return MathsProgressOut(**summarize_maths(store.history.maths(learner_id), language, time.time(),
                                              level=_maths_level(learner, language)))


# --- teach the cat: the child catches the tutor's mistakes (athena/teach.py) ------------

class TeachOut(BaseModel):
    id: str
    language: Language
    title: str
    sentences: list[str]  # the story as written: what the child sees
    display: list[list[DisplayWord]]
    mistakes: int  # how many to find
    cat_picture: str | None  # the child's reading buddy (a cat unless chosen otherwise)
    buddy_ne: str = "बिरालो"
    buddy_en: str = "cat"


class TeachTap(BaseModel):
    index: int = Field(ge=0, le=500)


class TeachTapOut(BaseModel):
    caught: bool
    found: list[int]  # word indices caught so far
    left: int
    word: str | None  # the right word, when caught (to hear it said properly)


_teach: dict[str, dict] = {}
teach_limit = RateLimit(per_ip=10, global_=60)


def _teach_get(tid: str) -> dict | None:
    """An open round: from memory, else rebuilt from history (restart, or another instance).
    The words found also come from the round's tap events, so taps on any instance count."""
    learner_id = tid.rsplit("-", 1)[0]
    if "-" not in tid or not store.get_learner(learner_id):
        return None
    events = store.history.round_events(learner_id, tid)
    t = _teach.get(tid)
    if t is None:
        start = next((e for e in events if e.get("type") == "teach"), None)
        if not start:
            return None
        t = _teach.setdefault(tid, {**start, "learner": learner_id, "found": [], "at": start["at"]})
    caught = {e["index"] for e in events if e.get("type") == "teach_tap" and e.get("caught")}
    t["found"] = sorted({*t["found"], *caught})
    return t


@app.post("/api/learners/{learner_id}/teach/{language}", response_model=TeachOut, dependencies=[Depends(teach_limit)])
def teach_start(learner_id: str, language: Language) -> TeachOut:
    """A story the child has read, as the cat will read it (with mistakes chosen in code)."""
    import random as _random
    import uuid as _uuid

    from athena.insights import error_patterns
    from athena.teach import SUBTLE_FROM, cat_sentences, name_words, plan_mistakes, size_for

    learner = store.get_learner(learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    if not learner.controls.get("teach", True):
        raise HTTPException(403, "teach_off")
    limit = learner.settings.get("daily_minutes", 0)
    if limit and _used_today(learner) >= limit:
        raise HTTPException(403, "daily_limit")
    stories = [r for r in store.history.stories(learner.id) if r["lang"] == language and r["readings"] and r.get("sentences")]
    if not stories:
        raise HTTPException(404, "read a story first")
    rng = _random.Random()
    story = rng.choice(stories[:5])  # one of the last few read
    size = learner.level.get(language, 1)
    n_mistakes, n_sentences = size_for(size)  # older, stronger readers: more, subtler mistakes
    sentences = story["sentences"][:n_sentences]
    words = tokens(language, " ".join(sentences))
    display = display_words(language, sentences)
    skip = name_words(language, sentences, words, [n for n in learner.name.values() if n])  # never a name
    readings = [r for st in stories for r in st["readings"]]
    prefer = [p.kind for p in error_patterns(language, readings)]
    practising = {u.split(":", 1)[1] for u in practice_targets(learner.units[language])}
    mistakes = plan_mistakes(language, words, skip, prefer, practising, rng, n_mistakes, size >= SUBTLE_FROM)
    if not mistakes:
        raise HTTPException(404, "no word to change in this story")
    cat = cat_sentences(language, sentences, [[d.indices for d in line] for line in display], words, mistakes)
    tid = f"{learner.id}-{_uuid.uuid4().hex[:12]}"
    event = {"type": "teach", "story_id": tid, "at": time.time(), "lang": language, "from_story": story["story_id"],
             "title": story.get("title", ""), "sentences": sentences, "cat_sentences": cat, "mistakes": mistakes}
    store.history.append(learner.id, event)
    _teach[tid] = {**event, "learner": learner.id, "found": []}
    from athena.agents.picture import concrete_noun

    b_ne, b_en = buddy(learner.profile)
    return TeachOut(id=tid, language=language, title=story.get("title", ""), sentences=sentences, display=display,
                    mistakes=len(mistakes), buddy_ne=b_ne, buddy_en=b_en,
                    cat_picture=f"/api/pictures/ne/{n}" if (n := concrete_noun("ne", b_ne)) else None)


@app.get("/api/teach/{tid}/narration", response_model=list[NarrationSentence], dependencies=[Depends(narrate_limit)])
def teach_narration(tid: str) -> list[NarrationSentence]:
    """The cat reading per sentence, with word timings, so the word being said lights up.
    A mistake changes one word into one word, so the indices are the story's own."""
    from athena.narration import narrate

    t = _teach_get(tid)
    if not t:
        raise HTTPException(404, "not found")
    try:
        parts = narrate(t["lang"], t["cat_sentences"])
    except Exception:  # noqa: BLE001
        log.exception("teach narration failed")
        raise HTTPException(503, "reading aloud is not available right now") from None
    return [
        NarrationSentence(text=p["text"], audio_url=f"/api/narration/{p['audio_key']}", words=p["words"]) for p in parts
    ]


@app.get("/api/teach/{tid}/words/{index}/audio", dependencies=[Depends(narrate_limit)])
def teach_word_audio(tid: str, index: int) -> Response:
    """One word said properly (after the child catches the cat's mistake on it)."""
    t = _teach_get(tid)
    words = tokens(t["lang"], " ".join(t["sentences"])) if t else []
    if not t or not 0 <= index < len(words):
        raise HTTPException(404, "not found")
    return Response(tts.speak_word(t["lang"], words[index]), media_type="audio/wav",
                    headers={"Cache-Control": "public, max-age=86400"})


@app.get("/api/teach/{tid}/hints")
def teach_hints(tid: str) -> dict:
    """"Show me": the words still to find. Logged, so parents see the cat's mistakes the child
    needed help with."""
    t = _teach_get(tid)
    if not t:
        raise HTTPException(404, "not found")
    left = [m["index"] for m in t["mistakes"] if m["index"] not in t["found"]]
    store.history.append(t["learner"], {"type": "teach_hint", "story_id": tid, "at": time.time(), "left": left})
    return {"left": left}


@app.post("/api/teach/{tid}/tap", response_model=TeachTapOut)
def teach_tap(tid: str, req: TeachTap) -> TeachTapOut:
    """The child points at a word the cat got wrong. Code checks it; never "wrong" to the child."""
    t = _teach_get(tid)
    if not t:
        raise HTTPException(404, "not found")
    m = next((m for m in t["mistakes"] if m["index"] == req.index), None)
    caught = m is not None
    if caught and req.index not in t["found"]:
        t["found"] = sorted({*t["found"], req.index})
    store.history.append(t["learner"], {"type": "teach_tap", "story_id": tid, "at": time.time(), "index": req.index,
                                        "caught": caught, "kind": m["kind"] if m else None})
    return TeachTapOut(caught=caught, found=t["found"], left=len(t["mistakes"]) - len(t["found"]),
                       word=m["word"] if m else None)


class SkillGraphOut(BaseModel):
    language: Language
    next: list[dict]  # [{unit, needs: [{unit, known}]}]: introduced next, prerequisites all known
    waiting: list[dict]  # [{unit, needs: [{unit, known}]}]: held back by a prerequisite
    maths: list[dict]  # [{id, label_en, label_ne, needs, problems, first_try, status}]


@app.get("/api/learners/{learner_id}/skills/{language}", response_model=SkillGraphOut)
def learner_skills(learner_id: str, language: Language) -> SkillGraphOut:
    """The skill graph for the teacher view: what comes next and what waits on what."""
    from athena.skills import maths_skills, prerequisites, waiting

    learner = store.get_learner(learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    units = learner.units[language]
    nxt = next_units(language, units)
    return SkillGraphOut(
        language=language,
        next=[{"unit": u, "needs": [{"unit": p, "known": True} for p in prerequisites(language, u)]} for u in nxt],
        waiting=[w for w in waiting(language, units) if w["unit"] not in nxt],
        maths=maths_skills(store.history.maths(learner.id), language, _maths_level(learner, language)),
    )


class GlossLine(BaseModel):
    text: str
    roman: str  # romanised in code (athena/gloss.py)
    english: str  # translated for grown-ups


class GlossOut(BaseModel):
    title: GlossLine
    sentences: list[GlossLine]


class NepaliNameOut(BaseModel):
    ne: str  # "" when no good spelling came back: the grown-up types it


name_limit = RateLimit(per_ip=30, global_=200)


@app.get("/api/name/nepali", response_model=NepaliNameOut, dependencies=[Depends(name_limit)])
def nepali_name(en: str = Query(min_length=1, max_length=20, pattern=EN_NAME)) -> NepaliNameOut:
    """Onboarding asks the English name first: this suggests the Nepali spelling, which can be edited."""
    from athena.names import to_nepali

    try:
        return NepaliNameOut(ne=to_nepali(en))
    except Exception:  # noqa: BLE001 - model unavailable: the grown-up types the Nepali name
        log.warning("nepali name failed")
        raise HTTPException(503, "Nepali spelling not available right now") from None


gloss_limit = RateLimit(per_ip=20, global_=120)


def _gloss(lang: str, title: str, sentences: list[str]) -> GlossOut:
    from athena.gloss import gloss

    if lang != "ne":
        raise HTTPException(404, "only Nepali stories have an English gloss")
    try:
        return GlossOut(**gloss(title, sentences))
    except Exception:  # noqa: BLE001 - model unavailable: no gloss, the story still works
        log.warning("gloss failed")
        raise HTTPException(503, "translation not available right now") from None


@app.get("/api/stories/{story_id}/gloss", response_model=GlossOut, dependencies=[Depends(gloss_limit)])
def story_gloss(story_id: str) -> GlossOut:
    """"Show in English" for grown-ups: this story's sentences romanised and translated."""
    s = store.get_story(story_id)
    if not s:
        raise HTTPException(404, "story not found")
    return _gloss(s.language, s.result.title, s.result.sentences)


@app.get("/api/learners/{learner_id}/stories/{story_id}/gloss", response_model=GlossOut, dependencies=[Depends(gloss_limit)])
def history_gloss(learner_id: str, story_id: str) -> GlossOut:
    r = store.history.story(learner_id, story_id) if store.get_learner(learner_id) else None
    if not r:
        raise HTTPException(404, "story not found")
    return _gloss(r["lang"], r.get("title", ""), r.get("sentences", []))


# --- clap the beats (athena/clap.py): rhythm and phonological awareness ------------------

class ClapWordOut(BaseModel):
    word: str
    beats: list[str]
    picture_url: str | None


class ClapIn(BaseModel):
    word: str = Field(min_length=1, max_length=40)
    taps: int = Field(ge=0, le=20)


class ClapResult(BaseModel):
    correct: bool
    beats: list[str]


clap_limit = RateLimit(per_ip=30, global_=200)


@app.get("/api/learners/{learner_id}/clap/{language}", response_model=list[ClapWordOut], dependencies=[Depends(clap_limit)])
def clap_round(learner_id: str, language: Language) -> list[ClapWordOut]:
    """A round of words the child can read, with their beats (code, no model)."""
    import random as _random

    from athena.agents.picture import concrete_noun
    from athena.clap import round_words

    learner = store.get_learner(learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    words = round_words(language, allowed(learner.units[language]), _random.Random(), story_size=learner.level.get(language, 1))
    out = []
    for w in words:
        noun = concrete_noun(language, w["word"])
        out.append(ClapWordOut(word=w["word"], beats=w["beats"],
                               picture_url=f"/api/pictures/{language}/{noun}" if noun else None))
    return out


@app.get("/api/learners/{learner_id}/clap/{language}/audio/{word}", dependencies=[Depends(narrate_limit)])
def clap_audio(learner_id: str, language: Language, word: str) -> Response:
    """The word said aloud: only words this child can read (no open voice service)."""
    from athena.lexicon import decodable_words

    learner = store.get_learner(learner_id)
    if not learner or word not in set(decodable_words(language, allowed(learner.units[language]))):
        raise HTTPException(404, "not a word for this child")
    return Response(tts.speak_word(language, word), media_type="audio/wav", headers={"Cache-Control": "public, max-age=86400"})


@app.post("/api/learners/{learner_id}/clap/{language}", response_model=ClapResult)
def clap_answer(learner_id: str, language: Language, req: ClapIn) -> ClapResult:
    """Count the taps against the beats (code). Logged for the parent; mastery unchanged."""
    from athena.clap import beats

    learner = store.get_learner(learner_id)
    if not learner:
        raise HTTPException(404, "learner not found")
    b = beats(language, req.word)
    if not b:
        raise HTTPException(404, "not a clapping word")
    correct = req.taps == len(b)
    store.history.append(learner.id, {"type": "clap", "story_id": f"clap-{int(time.time() * 1000)}", "at": time.time(),
                                      "lang": language, "word": req.word, "beats": len(b), "taps": req.taps,
                                      "correct": correct})
    return ClapResult(correct=correct, beats=b)


class PartOut(BaseModel):
    text: str
    units: list[str]
    tricky: bool  # behind this child's error in the latest reading


class AnchorOut(BaseModel):
    glyph: str
    word: str
    picture_url: str | None


class WordHelpOut(BaseModel):
    index: int
    word: str
    picture_url: str | None  # concrete nouns only; stable per word
    outcome: str | None
    heard: str | None
    parts: list[PartOut]
    styles: list[str]  # ways to re-teach, best first for this child (athena/reteach.py)
    anchors: list[AnchorOut] = []  # the tricky letter tied to a familiar word ("ख, खसीको ख")


class RetryOut(BaseModel):
    correct: bool
    heard: str


tts_limit = RateLimit(per_ip=40, global_=200)


def _story_word(story_id: str, index: int) -> tuple[Story, str]:
    s = store.get_story(story_id)
    if not s:
        raise HTTPException(404, "story not found")
    words = tokens(s.language, " ".join(s.result.sentences))
    if not 0 <= index < len(words):
        raise HTTPException(404, "no such word")
    return s, words[index]


@app.get("/api/stories/{story_id}/words/{index}", response_model=WordHelpOut)
def word_help(story_id: str, index: int) -> WordHelpOut:
    """Re-teach view of one word: its parts, with the ones behind the child's error marked."""
    s, word = _story_word(story_id, index)
    result = next((w for w in s.readings[-1].words if w.index == index), None) if s.readings else None
    wrong = set(result.error_units) if result else set()
    from athena.agents.picture import concrete_noun

    from athena.reteach import anchors, style_order

    noun = concrete_noun(s.language, word)
    parts = word_parts(s.language, word)
    anch = anchors(s.language, word, [(list(p.units), bool(wrong & set(p.units))) for p in parts])
    return WordHelpOut(
        index=index,
        word=word,
        picture_url=f"/api/pictures/{s.language}/{noun}" if noun else None,
        outcome=result.outcome if result else None,
        heard=result.heard if result else None,
        parts=[PartOut(text=p.text, units=list(p.units), tricky=bool(wrong & set(p.units))) for p in parts],
        styles=style_order(_reteach_events(s.learner_id, s.language), has_picture=bool(noun), has_anchor=bool(anch)),
        anchors=[AnchorOut(glyph=a["glyph"], word=a["word"],
                           picture_url=f"/api/pictures/{s.language}/{n}" if (n := concrete_noun(s.language, a["word"])) else None)
                 for a in anch],
    )


@app.get("/api/stories/{story_id}/words/{index}/anchors/{k}/audio", dependencies=[Depends(narrate_limit)])
def word_anchor_audio(story_id: str, index: int, k: int) -> Response:
    """The anchor said as a teacher would ("ख, खसीको ख"). Built only from this story word."""
    from athena.reteach import anchors

    s, word = _story_word(story_id, index)
    result = next((w for w in s.readings[-1].words if w.index == index), None) if s.readings else None
    wrong = set(result.error_units) if result else set()
    anch = anchors(s.language, word, [(list(p.units), bool(wrong & set(p.units))) for p in word_parts(s.language, word)])
    if not 0 <= k < len(anch):
        raise HTTPException(404, "no such anchor")
    return Response(tts.speak_word(s.language, anch[k]["phrase"]), media_type="audio/wav",
                    headers={"Cache-Control": "public, max-age=86400"})


def _reteach_events(learner_id: str, language: str) -> list[dict]:
    return [e for st in store.history.stories(learner_id) if st["lang"] == language for e in st.get("reteach", [])]


@app.get("/api/stories/{story_id}/words/{index}/audio", dependencies=[Depends(tts_limit)])
def word_audio(story_id: str, index: int) -> Response:
    """Speak one word of a story. Only story words: never arbitrary text (no open TTS proxy)."""
    s, word = _story_word(story_id, index)
    return Response(tts.speak_word(s.language, word), media_type="audio/wav", headers={"Cache-Control": "public, max-age=86400"})


class QuestionOptionOut(BaseModel):
    word: str  # words only: no pictures on the answer tiles


class QuestionOut(BaseModel):
    k: int
    question: str  # spoken to the child (/audio); its text is shown small for grown-ups
    options: list[QuestionOptionOut]  # three words; the answer is never sent


class AnswerIn(BaseModel):
    choice: str


class AnswerOut(BaseModel):
    correct: bool
    sentence: int  # the story sentence that holds the answer: "let's look back" highlights it
    first_try: bool


QUESTION_WAIT_S = 12  # questions are written while the child reads; wait this long at most


def _story_questions(story_id: str):
    s = store.get_story(story_id)
    if not s:
        raise HTTPException(404, "story not found")
    if s.questions is None and (learner := store.get_learner(s.learner_id)):
        _start_questions(s, learner)  # made on another instance, questions not saved yet
    if s.questions is None:
        return s, []
    try:
        return s, s.questions.result(timeout=QUESTION_WAIT_S)
    except Exception:  # noqa: BLE001 - no questions is fine: the child just goes on
        return s, []


@app.get("/api/stories/{story_id}/questions", response_model=list[QuestionOut])
def story_questions(story_id: str) -> list[QuestionOut]:
    """Did they understand? 1-3 checked questions with word answers (athena/questions.py)."""
    s, qs = _story_questions(story_id)
    return [QuestionOut(k=k, question=q.question, options=[QuestionOptionOut(word=o) for o in q.options])
            for k, q in enumerate(qs)]


@app.get("/api/stories/{story_id}/questions/{k}/audio", dependencies=[Depends(tts_limit)])
def question_audio(story_id: str, k: int) -> Response:
    """The question, spoken. Only this story's checked questions: no open voice service."""
    s, qs = _story_questions(story_id)
    if not 0 <= k < len(qs):
        raise HTTPException(404, "no such question")
    return Response(tts.speak_word(s.language, qs[k].question), media_type="audio/wav",
                    headers={"Cache-Control": "private, max-age=86400"})


@app.post("/api/stories/{story_id}/questions/{k}", response_model=AnswerOut)
def answer_question(story_id: str, k: int, req: AnswerIn) -> AnswerOut:
    """The child tapped a picture. Only the first tap counts toward 'understood'."""
    s, qs = _story_questions(story_id)
    if not 0 <= k < len(qs) or req.choice not in qs[k].options:
        raise HTTPException(404, "no such question or option")
    q = qs[k]
    first = not q.tries
    q.tries.append(req.choice)
    store.put_story(s, ("questions",))
    correct = req.choice == q.answer
    if first:
        learner = store.get_learner(s.learner_id)
        if learner:
            learner.understood.setdefault(s.language, []).append([time.time(), correct])
            learner.understood[s.language] = learner.understood[s.language][-50:]
            store.save()
            store.history.append(learner.id, {"type": "question", "story_id": s.id, "at": time.time(), "lang": s.language,
                                              "k": k, "question": q.question, "answer": q.answer, "choice": req.choice,
                                              "correct": correct, "source": q.source})
    return AnswerOut(correct=correct, sentence=q.sentence, first_try=first)


picture_limit = RateLimit(per_ip=20, global_=100)


@app.get("/api/pictures/{language}/{noun}", dependencies=[Depends(picture_limit)])
def noun_picture(language: Language, noun: str) -> Response:
    """Picture cue for a concrete noun. One stable URL per word, so browsers and the disk
    cache share it across every story and child. Only whitelisted nouns: never an open
    image generator."""
    from athena.agents.picture import concrete_noun, picture

    base = concrete_noun(language, noun)
    if base != noun:
        raise HTTPException(404, "no picture for this word")
    try:
        data, mime = picture(language, noun)
    except Exception:  # noqa: BLE001 - quota/model error: the help card just shows no picture
        log.warning("picture unavailable for %s", noun)
        raise HTTPException(503, "picture not available right now") from None
    return Response(data, media_type=mime, headers={"Cache-Control": "public, max-age=2592000, immutable"})


@app.post("/api/stories/{story_id}/words/{index}/read", response_model=RetryOut, dependencies=[Depends(read_limit)])
def word_retry(
    story_id: str, index: int, audio: UploadFile = File(...), styles: str = Form(""), trigger: str = Form("tap")
) -> RetryOut:
    """Try one word again. Practice only: mastery is not changed. No STT hint (a hint would
    pull the transcript toward the expected word and hide a repeat mistake). Audio not kept.
    styles: the re-teach ways used before this try, in order ("hear,parts"): logged so the
    card learns which way works for this child."""
    from athena.reteach import STYLES

    s, word = _story_word(story_id, index)
    used = [x for x in styles.split(",") if x in STYLES][:10]
    data = audio.file.read(MAX_AUDIO_BYTES + 1)
    if not data or len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(400, "bad recording")
    t = stt.transcribe(s.language, data, audio.content_type or "audio/webm", [word], hints=False)
    del data
    heard = tokens(s.language, t.text)
    correct = any(fold(s.language, h) == fold(s.language, word) for h in heard)
    store.history.append(s.learner_id, {"type": "reteach", "story_id": s.id, "at": time.time(), "index": index,
                                        "word": word, "styles": used, "correct": correct,
                                        "trigger": trigger if trigger in ("tap", "repeat", "pause") else "tap"})
    return RetryOut(correct=correct, heard=t.text)


live_limit = RateLimit(per_ip=12, global_=60)


@app.websocket("/api/stories/{story_id}/live")
async def live_follow(ws: WebSocket, story_id: str) -> None:
    """Live follow-along while the child reads: the browser streams 16 kHz PCM, we stream it
    to speech-to-text and send back which story words were heard and which is next.
    A visual guide only; the reading is still scored from the full recording. Audio is not kept."""
    from athena.assess.live import LiveTracker
    from athena.assess.stream import StreamSession

    from starlette.concurrency import run_in_threadpool

    try:
        live_limit(ws)  # same per-IP / global caps as other model endpoints
    except HTTPException:
        await ws.close(code=4429)
        return
    s = await run_in_threadpool(store.get_story, story_id)  # a Firestore read: not on the event loop
    if not s:
        await ws.close(code=4404)
        return
    await ws.accept()
    tracker = LiveTracker(s.language, " ".join(s.result.sentences))
    loop = asyncio.get_running_loop()
    out: asyncio.Queue = asyncio.Queue()
    session = StreamSession(
        s.language,
        on_text=lambda text: loop.call_soon_threadsafe(out.put_nowait, ("text", text)),
        on_done=lambda err: loop.call_soon_threadsafe(out.put_nowait, ("done", err)),
        phrases=sorted(set(tokens(s.language, " ".join(s.result.sentences)))),
    )
    session.start()

    async def send_updates() -> None:
        last = None
        while True:
            kind, value = await out.get()
            if kind == "done":
                await ws.send_json({"done": True, "error": value})
                return
            heard, nxt = tracker.update(value)
            if (heard, nxt) != last:
                last = (heard, nxt)
                await ws.send_json({"heard": heard, "next": nxt, "text": value})

    sender = asyncio.create_task(send_updates())
    try:
        while True:
            msg = await ws.receive()
            if msg.get("type") == "websocket.disconnect":
                break
            if msg.get("bytes"):
                if not session.feed(msg["bytes"]):
                    break  # audio cap reached
            elif msg.get("text") == "stop":
                break
    except WebSocketDisconnect:
        pass
    finally:
        session.close()
        try:
            await asyncio.wait_for(sender, timeout=5)
        except (asyncio.TimeoutError, Exception):  # noqa: BLE001
            sender.cancel()
        try:
            await ws.close()
        except Exception:  # noqa: BLE001 - already closed
            pass


@app.get("/api/learners/{learner_id}/current/{language}", response_model=StoryOut | None)
def current_story(learner_id: str, language: Language) -> StoryOut | None:
    """Today's story the child opened but didn't finish reading (UX_AUDIT §9 B2): coming back
    opens it again, instead of a new choice and a new story to write. None if there isn't one."""
    from athena.dashboard import _same_day

    if not store.get_learner(learner_id):
        raise HTTPException(404, "learner not found")
    now = time.time()
    open_ = [s for s in store.open_stories(learner_id)
             if s.language == language and s.result.outcome != "letters" and _same_day(s.created_at, now)]
    return story_out(max(open_, key=lambda s: s.created_at)) if open_ else None


@app.get("/api/stories/{story_id}", response_model=StoryOut)
def get_story(story_id: str) -> StoryOut:
    s = store.get_story(story_id)
    if not s:
        raise HTTPException(404, "story not found")
    return story_out(s)


@app.get("/api/media/{media_id}")
def get_media(media_id: str) -> Response:
    found = media.load(media_id)
    if not found:
        raise HTTPException(404, "not found")
    data, mime = found
    return Response(data, media_type=mime, headers={"Cache-Control": "public, max-age=86400, immutable"})


# --- SPA -----------------------------------------------------------------------

if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str) -> FileResponse:
        if path.startswith("api/"):
            raise HTTPException(404)
        f = DIST / path
        if path and f.is_file() and DIST in f.resolve().parents:
            return FileResponse(f)
        return FileResponse(DIST / "index.html", headers={"Cache-Control": "no-cache"})

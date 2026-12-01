"""Scale-out check against a deployed Athena: any instance serves any request (MAX_INSTANCES > 1).

  .venv/bin/python scripts/scalecheck.py https://<service-url> [--clients 20] [--rounds 5]

Every response names the instance that served it (X-Athena-Instance). The Cloud Run affinity
cookie (GAESA) is dropped before each request, so requests spread over the instances; the
family cookie is kept. Deploy with MIN_INSTANCES=2 or more for the check: with one warm
instance and little traffic, Cloud Run sends everything to it.

1. Flow: a new family's Leo (English) gets a story, which is then fetched, read to him,
   read aloud (the story's own narration as the "child"), closed and gone from "current",
   one request per step. Passes with no 404/5xx; "cross-instance" when 2+ instances served it.
2. Load: --clients new families in parallel, each reading its children, Leo and his story
   history --rounds times (no model calls). Reports p50/p95 and how many instances served.

Costs: the flow only: one story (ready-made shelf story when there is one, else Gemini writes
it), one narration sentence and one Speech-to-Text call.
"""

import argparse
import concurrent.futures as cf
import json
import shutil
import statistics
import subprocess
import sys
import time
import urllib.error
import urllib.request
import uuid
from http.cookiejar import CookieJar

AFFINITY_COOKIE = "GAESA"


class Client:
    """One browser: keeps the family cookie, never the instance-affinity cookie."""

    def __init__(self, base: str) -> None:
        self.base = base.rstrip("/")
        self.jar = CookieJar()
        self.http = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))
        self.log: list[tuple[str, int, str, float]] = []  # (step, status, instance, seconds)

    def _drop_affinity(self) -> None:
        for c in [c for c in self.jar if c.name == AFFINITY_COOKIE]:
            self.jar.clear(c.domain, c.path, c.name)

    def call(self, step: str, method: str, path: str, body: bytes | None = None,
             ctype: str = "application/json", timeout: float = 120) -> tuple[int, bytes]:
        self._drop_affinity()
        req = urllib.request.Request(self.base + path, data=body, method=method,
                                     headers={"Content-Type": ctype} if body is not None else {})
        t0 = time.perf_counter()
        try:
            with self.http.open(req, timeout=timeout) as r:
                status, data, inst = r.status, r.read(), r.headers.get("X-Athena-Instance", "?")
        except urllib.error.HTTPError as e:
            status, data, inst = e.code, e.read(), e.headers.get("X-Athena-Instance", "?")
        self.log.append((step, status, inst, time.perf_counter() - t0))
        return status, data

    def json(self, step: str, method: str, path: str, payload=None, **kw):
        body = None if payload is None else json.dumps(payload).encode()
        status, data = self.call(step, method, path, body, **kw)
        if status >= 400:
            raise RuntimeError(f"{step}: HTTP {status} {data[:200]!r}")
        return json.loads(data) if data else None


def _leo(c: Client) -> dict:
    learners = c.json("family", "GET", "/api/learners")  # a new family gets its demo copies
    return next(x for x in learners if x["name"].get("en") == "Leo")


def _webm(wav: bytes) -> tuple[bytes, str]:
    """What MediaRecorder sends; plain WAV if ffmpeg is missing."""
    if not shutil.which("ffmpeg"):
        return wav, "audio/wav"
    out = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", "pipe:0", "-c:a", "libopus", "-f", "webm", "pipe:1"],
                         input=wav, capture_output=True, check=True).stdout
    return out, "audio/webm"


def _multipart(fields: dict[str, str], name: str, filename: str, data: bytes, mime: str) -> tuple[bytes, str]:
    b = uuid.uuid4().hex
    parts = [f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in fields.items()]
    parts.append(f'--{b}\r\nContent-Disposition: form-data; name="{name}"; filename="{filename}"\r\n'
                 f"Content-Type: {mime}\r\n\r\n".encode() + data + b"\r\n")
    return b"".join(parts) + f"--{b}--\r\n".encode(), f"multipart/form-data; boundary={b}"


def flow(base: str) -> Client:
    c = Client(base)
    leo = _leo(c)
    story = c.json("start story", "POST", "/api/session/start", {"learner_id": leo["id"], "language": "en"}, timeout=180)
    sid = story["id"]
    for i in range(3):
        c.json(f"fetch story #{i + 1}", "GET", f"/api/stories/{sid}")
    part = c.json("read to me: part 0", "GET", f"/api/stories/{sid}/narration/0", timeout=60)
    if not part["words"]:  # part 0 is "the story is about ...": take the first sentence
        part = c.json("read to me: part 1", "GET", f"/api/stories/{sid}/narration/1", timeout=60)
    status, wav = c.call("read to me: audio", "GET", part["audio_url"])
    if status != 200:
        raise RuntimeError(f"narration audio: HTTP {status}")
    audio, mime = _webm(wav)
    body, ctype = _multipart({"story_id": sid, "duration_s": "6"}, "audio", "read.webm", audio, mime)
    status, data = c.call("read aloud", "POST", "/api/session/read", body, ctype)
    if status != 200:
        raise RuntimeError(f"read aloud: HTTP {status} {data[:200]!r}")
    c.json("open story #2", "GET", f"/api/stories/{sid}")
    c.json("close", "POST", "/api/session/close", {"story_id": sid})
    if c.json("current story", "GET", f"/api/learners/{leo['id']}/current/en") is not None:
        raise RuntimeError("the closed story is still offered as today's story")
    if not any(s["story_id"] == sid for s in c.json("story history", "GET", f"/api/learners/{leo['id']}/stories")):
        raise RuntimeError("the story is missing from the history")
    return c


def load(base: str, rounds: int) -> Client:
    c = Client(base)
    leo = _leo(c)
    for _ in range(rounds):
        c.json("learners", "GET", "/api/learners")
        c.json("learner", "GET", f"/api/learners/{leo['id']}")
        c.json("story history", "GET", f"/api/learners/{leo['id']}/stories")
    return c


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("base", help="service URL, e.g. https://athena-xxxx.a.run.app")
    ap.add_argument("--clients", type=int, default=20)
    ap.add_argument("--rounds", type=int, default=5)
    args = ap.parse_args()

    print(f"1. flow on {args.base}")
    try:
        c = flow(args.base)
    except Exception as e:  # noqa: BLE001
        print(f"FLOW FAILED: {e}")
        return 1
    for step, status, inst, s in c.log:
        print(f"   {step:<22} {status}  instance {inst}  {s * 1000:6.0f} ms")
    flow_instances = {x[2] for x in c.log}
    print(f"   flow OK on {len(flow_instances)} instance(s)"
          + ("  (cross-instance)" if len(flow_instances) > 1 else "  (one instance: deploy with MIN_INSTANCES=2)"))

    print(f"2. load: {args.clients} families x {args.rounds} rounds")
    t0 = time.perf_counter()
    with cf.ThreadPoolExecutor(args.clients) as pool:
        futures = [pool.submit(load, args.base, args.rounds) for _ in range(args.clients)]
    clients, errors = [], []
    for f in futures:
        try:
            clients.append(f.result())
        except Exception as e:  # noqa: BLE001
            errors.append(str(e))
    calls = [x for cl in clients for x in cl.log if x[0] != "family"]  # the first call builds the family
    secs = sorted(x[3] for x in calls)
    if secs:
        p95 = secs[min(len(secs) - 1, int(len(secs) * 0.95))]
        print(f"   {len(calls)} reads in {time.perf_counter() - t0:.1f} s: p50 {statistics.median(secs) * 1000:.0f} ms, "
              f"p95 {p95 * 1000:.0f} ms, instances {len({x[2] for cl in clients for x in cl.log})}")
    bad = [x for x in calls if x[1] >= 400]
    for e in errors[:5]:
        print(f"   ERROR {e}")
    ok = not errors and not bad
    print(f"SCALECHECK {'SUCCESS' if ok else 'FAILED'}: {len(errors)} failed client(s), {len(bad)} bad response(s)")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())

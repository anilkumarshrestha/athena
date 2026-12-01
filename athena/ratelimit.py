"""Tiny sliding-window rate limiter. The public URL calls paid models; cap it."""

import threading
import time
from collections import defaultdict, deque

from fastapi import HTTPException
from starlette.requests import HTTPConnection


class RateLimit:
    def __init__(self, per_ip: int, global_: int, window_s: float = 60.0) -> None:
        self.per_ip, self.global_, self.window = per_ip, global_, window_s
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._all: deque[float] = deque()
        self._lock = threading.Lock()

    @staticmethod
    def client_ip(request: HTTPConnection) -> str:
        """Who is calling, as Cloud Run's front end saw it. It appends the caller's address to
        X-Forwarded-For, so the trusted entry is the last one (PROXY_HOPS from the right).
        The first entries are whatever the client sent: trusting those would let anyone send a
        new address with every request and never be limited."""
        from athena.config import settings

        hops = [h.strip() for h in request.headers.get("x-forwarded-for", "").split(",") if h.strip()]
        if hops:
            n = max(1, settings().proxy_hops)
            return hops[-n] if len(hops) >= n else hops[0]
        return request.client.host if request.client else "unknown"

    def __call__(self, request: HTTPConnection) -> None:  # HTTP requests and WebSockets
        now = time.monotonic()
        ip = self.client_ip(request)
        with self._lock:
            for q in (self._hits[ip], self._all):
                while q and now - q[0] > self.window:
                    q.popleft()
            if len(self._hits[ip]) >= self.per_ip or len(self._all) >= self.global_:
                raise HTTPException(429, "Too many stories at once. Please wait a minute.")
            self._hits[ip].append(now)
            self._all.append(now)

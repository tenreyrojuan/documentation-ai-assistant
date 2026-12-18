import math
import time
from collections import deque
from threading import Lock

from fastapi import Request

from app.domain.exceptions import RateLimitExceededError


class SlidingWindowRateLimiter:
    """In-memory sliding-window limiter used as application-layer defense-in-depth."""

    def __init__(self, max_requests: int, window_seconds: int) -> None:
        self._max_requests = max_requests
        self._window_seconds = window_seconds
        self._buckets: dict[str, deque[float]] = {}
        self._lock = Lock()

    def check(self, key: str) -> None:
        now = time.monotonic()
        cutoff = now - self._window_seconds

        with self._lock:
            bucket = self._buckets.get(key)
            if bucket is None:
                bucket = deque()
                self._buckets[key] = bucket

            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= self._max_requests:
                retry_after = max(1, math.ceil(self._window_seconds - (now - bucket[0])))
                raise RateLimitExceededError(
                    "Too many requests. Please wait before trying again.",
                    retry_after_seconds=retry_after,
                )

            bucket.append(now)

            if len(self._buckets) > 4096:
                stale_keys = [
                    bucket_key
                    for bucket_key, timestamps in self._buckets.items()
                    if not timestamps or timestamps[-1] <= cutoff
                ]
                for stale_key in stale_keys:
                    del self._buckets[stale_key]


def extract_client_ip(request: Request) -> str:
    forwarded_for = request.headers.get("X-Forwarded-For")
    if forwarded_for:
        return forwarded_for.split(",")[0].strip() or "unknown"
    real_ip = request.headers.get("X-Real-IP")
    if real_ip:
        return real_ip
    if request.client is not None:
        return request.client.host
    return "unknown"

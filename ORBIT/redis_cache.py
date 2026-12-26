"""Optional Redis cache for public server responses."""

import hashlib
import json
import logging
import os
import time

log = logging.getLogger(__name__)


class RedisCache:
    def __init__(self, url):
        self.client = None
        self.retry_after = 0.0
        if not url:
            return
        try:
            import redis

            self.client = redis.Redis.from_url(
                url, socket_connect_timeout=0.35, socket_timeout=0.35,
                decode_responses=True,
            )
            self.redis_error = redis.exceptions.RedisError
        except (ImportError, ValueError):
            log.warning("Redis cache is disabled. Check the Redis client and configuration.")

    @staticmethod
    def key(resource, coordinates):
        normalized = json.dumps(coordinates, separators=(",", ":")).encode("utf-8")
        return f"orbit:v1:{resource}:{hashlib.sha256(normalized).hexdigest()}"

    def get(self, key):
        if self.client is None or time.monotonic() < self.retry_after:
            return None
        try:
            result = self.client.get(key)
        except self.redis_error:
            self.retry_after = time.monotonic() + 15
            return None
        try:
            return json.loads(result) if result else None
        except (TypeError, ValueError):
            return None

    def put(self, key, value, ttl):
        if self.client is None or time.monotonic() < self.retry_after:
            return
        try:
            self.client.set(key, json.dumps(value, separators=(",", ":")), ex=ttl)
        except self.redis_error:
            self.retry_after = time.monotonic() + 15


shared_cache = RedisCache(os.environ.get("REDIS_URL"))

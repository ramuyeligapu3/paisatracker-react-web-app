"""Resolves a gateway by name from DB-stored credentials, with a short TTL
cache (connection reuse + admin credential changes picked up in <= ttl)."""
import asyncio
import hashlib
import json
import logging
import time
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, Mapping, Optional, Protocol, Tuple

from ..domain.exceptions import GatewayUnavailableError
from ..domain.interfaces import PaymentGateway

log = logging.getLogger("payments.provider")


@dataclass(frozen=True)
class GatewayConfig:
    provider: str
    environment: str = "sandbox"
    credentials: Mapping[str, Any] = field(default_factory=dict)

    def fingerprint(self) -> str:
        raw = json.dumps([self.provider, self.environment, dict(self.credentials)],
                         sort_keys=True, default=str)
        return hashlib.sha256(raw.encode()).hexdigest()


class GatewayConfigSource(Protocol):
    async def get_enabled(self, provider: str) -> Optional[GatewayConfig]: ...


class GatewayProvider:
    def __init__(self, config_source: GatewayConfigSource, registry, transport,
                 *, ttl_seconds: float = 60.0,
                 clock: Callable[[], float] = time.monotonic):
        self._source = config_source
        self._registry = registry
        self._transport = transport
        self._ttl = ttl_seconds
        self._clock = clock
        self._cache: Dict[str, Tuple[PaymentGateway, str, float]] = {}
        self._locks: Dict[str, asyncio.Lock] = {}

    async def get(self, name: str) -> PaymentGateway:
        key = (name or "").lower().strip()
        builder = self._registry.get_builder(key)  # validates the name first
        hit = self._cache.get(key)
        if hit and hit[2] > self._clock():
            return hit[0]
        lock = self._locks.setdefault(key, asyncio.Lock())
        async with lock:
            hit = self._cache.get(key)
            if hit and hit[2] > self._clock():
                return hit[0]
            cfg = await self._source.get_enabled(key)
            if cfg is None:
                self._cache.pop(key, None)
                raise GatewayUnavailableError(
                    f"Payment integration '{key}' is not enabled", code="gateway_disabled")
            fp = cfg.fingerprint()
            if hit and hit[1] == fp:
                gw = hit[0]  # credentials unchanged: reuse instance
            else:
                gw = builder(cfg, self._transport)
                log.info("gateway_built provider=%s env=%s", key, cfg.environment)
            self._cache[key] = (gw, fp, self._clock() + self._ttl)
            return gw

    def invalidate(self, name: Optional[str] = None) -> None:
        if name:
            self._cache.pop(name.lower().strip(), None)
        else:
            self._cache.clear()

    async def aclose(self) -> None:
        await self._transport.aclose()

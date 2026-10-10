"""Outbound HTTP for gateways: one pooled client, explicit timeouts, bounded
retries ONLY for idempotent calls (never retry a call that moves money)."""
import asyncio
import json
import logging
import random
import time
from dataclasses import dataclass, field
from typing import Any, Awaitable, Callable, Dict, Mapping, Optional, Protocol, Tuple

from ..domain.exceptions import PaymentGatewayError, PaymentTimeoutError

log = logging.getLogger("payments.http")
RETRY_STATUSES = frozenset({429, 500, 502, 503, 504})


class TransportTimeout(Exception):
    pass


class TransportError(Exception):
    pass


@dataclass(frozen=True)
class HttpResponse:
    status_code: int
    content: bytes = b""
    headers: Mapping[str, str] = field(default_factory=dict)

    @property
    def text(self) -> str:
        return self.content.decode("utf-8", errors="replace")

    def json(self) -> Any:
        try:
            return json.loads(self.content or b"null")
        except ValueError as exc:
            raise PaymentGatewayError("Gateway returned a non-JSON response",
                                      code="bad_gateway_response", retryable=True) from exc


class HttpTransport(Protocol):
    async def request(self, method: str, url: str, *, data: Optional[Dict[str, Any]] = None,
                      json_body: Optional[Dict[str, Any]] = None,
                      headers: Optional[Dict[str, str]] = None,
                      auth: Optional[Tuple[str, str]] = None) -> HttpResponse: ...

    async def aclose(self) -> None: ...


class HttpxTransport:
    """Production transport. httpx imported lazily so the core has no hard dependency."""

    def __init__(self, *, connect_timeout: float = 5.0, read_timeout: float = 15.0,
                 max_connections: int = 100, max_keepalive: int = 20):
        self._cfg = (connect_timeout, read_timeout, max_connections, max_keepalive)
        self._client = None

    def _get(self):
        if self._client is None:
            import httpx
            ct, rt, mc, mk = self._cfg
            self._client = httpx.AsyncClient(
                timeout=httpx.Timeout(rt, connect=ct),
                limits=httpx.Limits(max_connections=mc, max_keepalive_connections=mk))
        return self._client

    async def request(self, method, url, *, data=None, json_body=None, headers=None, auth=None):
        import httpx
        try:
            r = await self._get().request(method, url, data=data, json=json_body,
                                          headers=headers, auth=auth)
        except httpx.TimeoutException as exc:
            raise TransportTimeout(str(exc)) from exc
        except httpx.HTTPError as exc:
            raise TransportError(str(exc)) from exc
        return HttpResponse(r.status_code, r.content, dict(r.headers))

    async def aclose(self) -> None:
        if self._client is not None:
            await self._client.aclose()
            self._client = None


class GatewayHttpClient:
    def __init__(self, transport: HttpTransport, *, gateway: str, max_retries: int = 2,
                 backoff: float = 0.3,
                 sleep: Callable[[float], Awaitable[None]] = asyncio.sleep):
        self._t = transport
        self._gateway = gateway
        self._max_retries = max_retries
        self._backoff = backoff
        self._sleep = sleep

    async def request(self, method: str, url: str, *, operation: str, idempotent: bool,
                      data=None, json_body=None, headers=None, auth=None) -> HttpResponse:
        attempts = 1 + (self._max_retries if idempotent else 0)
        for attempt in range(1, attempts + 1):
            started = time.monotonic()
            last = attempt == attempts
            try:
                resp = await self._t.request(method, url, data=data, json_body=json_body,
                                             headers=headers, auth=auth)
            except TransportTimeout as exc:
                self._log(operation, "timeout", started, attempt, method=method, url=url, data=data, json_body=json_body)
                if last:
                    raise PaymentTimeoutError(
                        f"{self._gateway} {operation} timed out") from exc
            except TransportError as exc:
                self._log(operation, "transport_error", started, attempt, method=method, url=url, data=data, json_body=json_body)
                if last:
                    raise PaymentGatewayError(
                        f"{self._gateway} {operation} unreachable",
                        code="gateway_unreachable", retryable=True) from exc
            else:
                self._log(operation, resp.status_code, started, attempt, method=method, url=url, data=data, json_body=json_body, resp_body=resp.text)
                if resp.status_code in RETRY_STATUSES and not last:
                    pass  # fall through to backoff
                else:
                    return resp
            await self._sleep(self._backoff * (2 ** (attempt - 1)) + random.uniform(0, 0.1))
        raise PaymentGatewayError("unreachable")  # pragma: no cover

    def _log(self, operation, outcome, started, attempt, method=None, url=None, data=None, json_body=None, resp_body=None) -> None:
        ms = int((time.monotonic() - started) * 1000)
        req_payload = json_body or data
        payload_str = ""
        if req_payload:
            if isinstance(req_payload, dict):
                payload_str = json.dumps(req_payload, default=str)
            else:
                payload_str = str(req_payload)

        print(f"\n🌐 [GATEWAY HTTP REQUEST] Gateway: {self._gateway.upper()} | Op: {operation} | Method: {method} | URL: {url} | Attempt: {attempt}")
        if payload_str:
            print(f"  👉 [REQ PAYLOAD]: {payload_str}")
        print(f"👈 [GATEWAY HTTP RESPONSE] Gateway: {self._gateway.upper()} | Op: {operation} | Status: {outcome} ({ms} ms)")
        if resp_body:
            print(f"  👈 [RESP PAYLOAD]: {str(resp_body)[:800]}\n")

        log.info("🌐 [GATEWAY REQ] gateway=%s op=%s method=%s url=%s attempt=%d",
                 self._gateway, operation, method, url, attempt)
        if payload_str:
            log.info("   ➔ REQ PAYLOAD: %s", payload_str[:500])
        log.info("👈 [GATEWAY RESP] gateway=%s op=%s status=%s (%d ms)",
                 self._gateway, operation, outcome, ms)
        if resp_body:
            log.info("   ⬅ RESP PAYLOAD: %s", str(resp_body)[:500])



from typing import Any, Dict, Optional

from ...domain.exceptions import PaymentGatewayError
from ..http import GatewayHttpClient


class PayUClient:
    """Thin HTTP wrapper. Knows endpoints, nothing about business rules."""

    def __init__(self, http: GatewayHttpClient, *, key: str, base_url: str, info_url: str):
        self._http = http
        self.key = key
        self.base_url = base_url.rstrip("/")
        info = info_url.strip()
        self._info = info if "form=2" in info else f"{info}{'&' if '?' in info else '?'}form=2"

    @property
    def payment_url(self) -> str:
        return f"{self.base_url}/_payment"

    async def initiate_s2s(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        """S2S UPI-intent start. NOT retried: a retry could create a 2nd attempt."""
        resp = await self._http.request(
            "POST", self.payment_url, operation="initiate_s2s", idempotent=False, data=payload)
        try:
            body: Any = resp.json()
        except PaymentGatewayError:
            body = None
        return {"status_code": resp.status_code, "json": body, "text": resp.text[:2000]}

    async def command(self, command: str, hash_value: str, *, var1: str,
                      var2: Optional[str] = None, var3: Optional[str] = None,
                      idempotent: bool) -> Dict[str, Any]:
        data: Dict[str, Any] = {"key": self.key, "command": command, "var1": var1, "hash": hash_value}
        if var2 is not None:
            data["var2"] = var2
        if var3 is not None:
            data["var3"] = var3
        resp = await self._http.request("POST", self._info, operation=command,
                                        idempotent=idempotent, data=data)
        if resp.status_code >= 400:
            raise PaymentGatewayError(f"PayU {command} failed with HTTP {resp.status_code}",
                                      retryable=resp.status_code >= 500)
        body = resp.json()
        return body if isinstance(body, dict) else {"result": body}

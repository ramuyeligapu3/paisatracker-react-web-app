from typing import Any, Dict, Optional

from ...domain.exceptions import PaymentGatewayError
from ..http import GatewayHttpClient


class RazorpayClient:
    def __init__(self, http: GatewayHttpClient, *, key_id: str, key_secret: str,
                 base_url: str = "https://api.razorpay.com/v1"):
        self._http = http
        self._auth = (key_id, key_secret)
        self.base_url = base_url.rstrip("/")

    async def _call(self, method: str, path: str, *, operation: str, idempotent: bool,
                    json_body: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        resp = await self._http.request(
            method, f"{self.base_url}{path}", operation=operation, idempotent=idempotent,
            json_body=json_body, auth=self._auth, headers={"Content-Type": "application/json"})
        try:
            body = resp.json()
        except PaymentGatewayError:
            body = {}
        if resp.status_code >= 400:
            err = (body or {}).get("error", {}) if isinstance(body, dict) else {}
            raise PaymentGatewayError(
                err.get("description") or f"Razorpay {operation} failed (HTTP {resp.status_code})",
                code=err.get("code") or "gateway_error", retryable=resp.status_code >= 500)
        return body if isinstance(body, dict) else {}

    async def create_order(self, payload):          # money-moving: never retried
        return await self._call("POST", "/orders", operation="create_order", idempotent=False, json_body=payload)

    async def fetch_order(self, order_id):
        return await self._call("GET", f"/orders/{order_id}", operation="fetch_order", idempotent=True)

    async def fetch_order_payments(self, order_id):
        return await self._call("GET", f"/orders/{order_id}/payments", operation="fetch_order_payments", idempotent=True)

    async def refund(self, payment_id, payload):    # money-moving: never retried
        return await self._call("POST", f"/payments/{payment_id}/refund", operation="refund",
                                idempotent=False, json_body=payload)

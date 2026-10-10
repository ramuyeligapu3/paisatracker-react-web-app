import logging
from typing import Any, Dict

from ...domain.entities import (
    CreatePaymentRequest, PaymentInitiationResult, PaymentVerificationResult,
    RefundRequest, RefundResult, VerifyPaymentRequest, WebhookEnvelope, WebhookResult,
)
from ...domain.enums import PaymentStatus
from ...domain.exceptions import PaymentGatewayError, PaymentVerificationError
from ...domain.interfaces import PaymentGateway
from ...domain.money import to_minor_units
from ..http import GatewayHttpClient
from ..provider import GatewayConfig
from .client import RazorpayClient
from .mapper import classify_event, map_order_status, money
from .signature import verify_checkout_signature, verify_webhook_signature

log = logging.getLogger("payments.razorpay")


class RazorpayGateway(PaymentGateway):
    """Tracking unit = Razorpay *order* (provider_payment_id stores order_xxx).
    Customer retries create new payment attempts under the same order."""
    name = "razorpay"

    def __init__(self, client: RazorpayClient, *, key_id: str, key_secret: str, webhook_secret: str):
        self._client = client
        self._key_id = key_id
        self._key_secret = key_secret
        self._webhook_secret = webhook_secret

    @classmethod
    def from_config(cls, cfg: GatewayConfig, transport) -> "RazorpayGateway":
        c = cfg.credentials
        key_id, secret = str(c.get("api_key", "")), str(c.get("secret_key", ""))
        if not key_id or not secret:
            raise PaymentGatewayError("Razorpay api_key/secret_key missing in integration settings",
                                      code="gateway_misconfigured")
        client = RazorpayClient(GatewayHttpClient(transport, gateway="razorpay"),
                                key_id=key_id, key_secret=secret,
                                base_url=c.get("base_url") or "https://api.razorpay.com/v1")
        return cls(client, key_id=key_id, key_secret=secret,
                   webhook_secret=str(c.get("webhook_secret") or c.get("secret_key") or ""))


    async def create_payment(self, request: CreatePaymentRequest) -> PaymentInitiationResult:
        minor = to_minor_units(request.amount, request.currency)
        req_body = {
            "amount": minor, "currency": request.currency,
            "receipt": f"rcpt_{request.payment_id}"[:40],
            "notes": {"payment_id": request.payment_id, "customer_id": request.customer_id,
                      "product": request.product_info[:100]},
        }
        print(f"\n🚀 [RAZORPAY CREATE ORDER REQUEST]: payment_id={request.payment_id} amount_minor={minor}")
        print(f"  👉 [RAZORPAY ORDER BODY]: {req_body}")
        order = await self._client.create_order(req_body)
        print(f"  👈 [RAZORPAY ORDER RESPONSE]: {order}")
        order_id = order.get("id")
        if not order_id:
            raise PaymentGatewayError("Razorpay returned no order id", code="bad_gateway_response")

        rzp_url = f"https://api.razorpay.com/v1/checkout/public?order_id={order_id}&key_id={self._key_id}"
        print(f"✅ [RAZORPAY ORDER CREATED]: order_id={order_id} checkout_url={rzp_url}\n")
        return PaymentInitiationResult(
            status=PaymentStatus.REQUIRES_ACTION, provider_payment_id=order_id,
            redirect_url=rzp_url,
            raw_reference={"rzp_order_id": order_id, "key_id": self._key_id,
                           "amount": minor, "currency": request.currency})


    async def verify_payment(self, request: VerifyPaymentRequest) -> PaymentVerificationResult:
        order_id = request.provider_payment_id
        if not order_id:
            raise PaymentVerificationError("No Razorpay order linked to this payment")
        raw = request.raw_data or {}
        rzp_pay, rzp_order, sig = (raw.get("razorpay_payment_id"), raw.get("razorpay_order_id"),
                                   raw.get("razorpay_signature"))
        if rzp_pay or rzp_order or sig:  # client submitted a checkout result: it must be authentic
            if rzp_order != order_id:
                raise PaymentVerificationError("Checkout order does not match this payment")
            if not verify_checkout_signature(self._key_secret, order_id, rzp_pay or "", sig or ""):
                raise PaymentVerificationError("Razorpay checkout signature invalid")
        # Authoritative status always comes from Razorpay, never from the client.
        order = await self._client.fetch_order(order_id)
        status = map_order_status(order.get("status", ""))
        amount = money(order, "amount_paid" if status == PaymentStatus.SUCCESS else "amount")
        return PaymentVerificationResult(
            payment_id=request.payment_id, status=status, amount=amount,
            raw_response={"order_status": order.get("status")})

    async def parse_webhook(self, envelope: WebhookEnvelope) -> WebhookResult:
        if not self._webhook_secret:
            raise PaymentGatewayError(
                "Razorpay webhook_secret is not configured; refusing unsigned webhooks",
                code="webhook_not_configured", retryable=True)
        if not verify_webhook_signature(self._webhook_secret, envelope.body,
                                        envelope.header("x-razorpay-signature")):
            raise PaymentVerificationError("Razorpay webhook signature verification failed")

        payload: Dict[str, Any] = envelope.payload()
        event = str(payload.get("event", ""))
        entities = payload.get("payload") or {}
        pay = (entities.get("payment") or {}).get("entity") or {}
        order = (entities.get("order") or {}).get("entity") or {}
        refund = (entities.get("refund") or {}).get("entity") or {}

        notes = pay.get("notes") or order.get("notes") or {}
        payment_id = notes.get("payment_id") if isinstance(notes, dict) else None
        if not payment_id and str(order.get("receipt", "")).startswith("rcpt_"):
            payment_id = order["receipt"][len("rcpt_"):]
        status, is_refund = classify_event(event)

        amount = None
        if status == PaymentStatus.SUCCESS:
            amount = money(order, "amount_paid") if event == "order.paid" else money(pay)
        return WebhookResult(
            event_type=event, signature_valid=True, raw_payload=payload,
            payment_id=payment_id,
            provider_order_ref=pay.get("order_id") or order.get("id"),
            provider_event_id=envelope.header("x-razorpay-event-id") or None,
            status=status, amount=amount,
            refund_id=refund.get("id") if is_refund else None,
            refund_amount=money(refund) if is_refund else None,
            error_code=pay.get("error_code") if event == "payment.failed" else None,
            error_message=pay.get("error_description") if event == "payment.failed" else None)

    async def refund_payment(self, request: RefundRequest) -> RefundResult:
        order_id = request.provider_payment_id
        if not order_id:
            raise PaymentGatewayError("No Razorpay order linked to this payment",
                                      code="refund_missing_provider_id")
        # Refunds target the captured *payment* (pay_xxx), not the order.
        items = (await self._client.fetch_order_payments(order_id)).get("items", [])
        captured = next((p for p in items if p.get("status") == "captured"), None)
        if captured is None:
            raise PaymentGatewayError("No captured Razorpay payment found for this order",
                                      code="refund_no_captured_payment")
        payload: Dict[str, Any] = {"amount": to_minor_units(request.amount, request.currency)}
        if request.refund_token:
            payload["receipt"] = request.refund_token[:40]
        if request.reason:
            payload["notes"] = {"reason": request.reason[:200]}
        res = await self._client.refund(captured["id"], payload)
        ok = str(res.get("status", "")).lower() in ("processed", "pending")
        return RefundResult(
            refund_id=str(res.get("id") or request.refund_token or ""), accepted=ok,
            amount=request.amount, raw_response={"status": res.get("status"), "id": res.get("id")},
            error_message=None if ok else "Razorpay refund not accepted")

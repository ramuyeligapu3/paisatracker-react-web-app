import logging
import uuid
from decimal import Decimal
from typing import Any, Dict

from ...domain.entities import (
    CreatePaymentRequest, PaymentInitiationResult, PaymentVerificationResult,
    RefundRequest, RefundResult, VerifyPaymentRequest, WebhookEnvelope, WebhookResult,
)
from ...domain.exceptions import PaymentGatewayError, PaymentVerificationError
from ...domain.interfaces import PaymentGateway
from ...domain.money import format_amount
from ..http import GatewayHttpClient
from ..provider import GatewayConfig
from .client import PayUClient
from .hash import PayUHashService
from .mapper import PayUMapper, _dec

log = logging.getLogger("payments.payu")

_DEFAULTS = {  # used only when base_url/info_url are not configured in the DB
    "production": ("https://secure.payu.in", "https://info.payu.in/merchant/postservice.php"),
    "sandbox": ("https://test.payu.in", "https://test.payu.in/merchant/postservice.php"),
}
_FALLBACK_PHONE = "9999999999"
_INTENT_IGNORE = {"payu_web", "payu", "web"}


def _clean(value: str, default: str, limit: int = 100) -> str:
    """'|' is PayU's hash separator; a stray one in a name breaks the hash."""
    return (value or default).replace("|", " ").strip()[:limit] or default


class PayUGateway(PaymentGateway):
    name = "payu"

    def __init__(self, client: PayUClient, hasher: PayUHashService):
        self._client = client
        self._hash = hasher

    @classmethod
    def from_config(cls, cfg: GatewayConfig, transport) -> "PayUGateway":
        c = cfg.credentials
        key, salt = str(c.get("key", "")), str(c.get("salt", ""))
        if not key or not salt:
            raise PaymentGatewayError("PayU key/salt missing in integration settings",
                                      code="gateway_misconfigured")
        env = "production" if cfg.environment.lower() in ("production", "live", "prod") else "sandbox"
        base, info = _DEFAULTS[env]
        client = PayUClient(GatewayHttpClient(transport, gateway="payu"), key=key,
                            base_url=c.get("base_url") or base, info_url=c.get("info_url") or info)
        return cls(client, PayUHashService(key, salt))

    # ------------------------------------------------------------------ create
    async def create_payment(self, request: CreatePaymentRequest) -> PaymentInitiationResult:
        amount = format_amount(request.amount, request.currency)
        productinfo = _clean(f"Order_{request.order_id}", "Order")
        firstname = _clean(request.customer_name, "Customer", 60)
        email = _clean(request.customer_email, "customer@example.com", 100)
        fields: Dict[str, Any] = {
            "key": self._client.key, "txnid": request.payment_id, "amount": amount,
            "productinfo": productinfo, "firstname": firstname, "email": email,
            "phone": request.customer_phone or _FALLBACK_PHONE,
            "surl": request.return_url, "furl": request.return_url,
            "hash": self._hash.generate_payment_hash(
                txnid=request.payment_id, amount=amount, productinfo=productinfo,
                firstname=firstname, email=email),
        }
        deeplink = None
        raw = None
        print(f"\n🚀 [PAYU CREATE PAYMENT] Payment ID: {request.payment_id} | Amount: {amount} | Phone: {fields.get('phone')} | UPI App: {request.upi_app}")
        print(f"  👉 [PAYU REQUEST FIELDS]: key={fields.get('key')} txnid={fields.get('txnid')} hash={fields.get('hash')[:20]}...")
        if request.upi_app and request.upi_app not in _INTENT_IGNORE:
            fields.update({"pg": "UPI", "bankcode": "INTENT", "txn_s2s_flow": "4",
                           "upiAppName": request.upi_app})
            try:
                res = await self._client.initiate_s2s(fields)
                deeplink = PayUMapper.extract_intent_uri(res.get("json"), res.get("text", ""))
                raw = {"status_code": res.get("status_code")}
                print(f"  👈 [PAYU S2S RESPONSE]: status={res.get('status_code')} deeplink={deeplink}")
            except PaymentGatewayError as exc:
                # Degrade to hosted checkout instead of failing the purchase.
                log.warning("payu_s2s_intent_failed payment_id=%s code=%s -> hosted checkout",
                            request.payment_id, exc.code)
                print(f"  ⚠️ [PAYU S2S FAILED -> HOSTED CHECKOUT]: {exc.message}")
        init_res = PayUMapper.map_initiation(
            redirect_url=self._client.payment_url, form_params=fields,
            deeplink=deeplink, raw=raw, payment_id=request.payment_id)
        print(f"✅ [PAYU INITIATED]: status={init_res.status.value} redirect={init_res.redirect_url}\n")
        return init_res

    # ------------------------------------------------------------------ verify
    async def verify_payment(self, request: VerifyPaymentRequest) -> PaymentVerificationResult:
        h = self._hash.generate_command_hash("verify_payment", request.payment_id)
        raw = await self._client.command("verify_payment", h, var1=request.payment_id, idempotent=True)
        return PayUMapper.map_verification(raw, request.payment_id)

    # ----------------------------------------------------------------- webhook
    async def parse_webhook(self, envelope: WebhookEnvelope) -> WebhookResult:
        p = envelope.payload()
        if p.get("key") and p["key"] != self._client.key:
            raise PaymentVerificationError("PayU merchant key mismatch")
        if not self._hash.verify_response_hash(p):
            raise PaymentVerificationError("PayU response hash verification failed")
        status_raw = str(p.get("status", ""))
        txnid = str(p.get("txnid") or "")
        mihpayid = str(p.get("mihpayid") or "")
        return WebhookResult(
            event_type=f"payu.payment.{status_raw.lower() or 'unknown'}",
            signature_valid=True, raw_payload=p, payment_id=txnid or None,
            provider_event_id=f"{status_raw.lower()}:{mihpayid}:{txnid}",
            provider_payment_id=mihpayid or None,
            status=PayUMapper.map_status(status_raw),
            amount=_dec(p.get("amount")),
            error_code=(p.get("error") or None) if status_raw.lower() != "success" else None,
            error_message=(p.get("error_Message") or None) if status_raw.lower() != "success" else None)

    # ------------------------------------------------------------------ refund
    async def refund_payment(self, request: RefundRequest) -> RefundResult:
        # PayU refunds are keyed by the PayU id (mihpayid), not our txnid, and each
        # request needs a unique token_id (var2) - reuse would block 2nd partial refunds.
        payu_id = request.provider_payment_id
        if not payu_id or payu_id == request.payment_id:
            raise PaymentGatewayError(
                "PayU transaction id (mihpayid) not known yet; verify the payment first",
                code="refund_missing_provider_id")
        token = request.refund_token or f"rf_{uuid.uuid4().hex[:16]}"
        h = self._hash.generate_command_hash("cancel_refund_transaction", payu_id)
        res = await self._client.command(
            "cancel_refund_transaction", h, var1=payu_id, var2=token,
            var3=format_amount(request.amount, request.currency), idempotent=False)
        ok = str(res.get("status")) == "1" or str(res.get("status")).lower() == "success"
        return RefundResult(
            refund_id=str(res.get("request_id") or token), accepted=ok, amount=request.amount,
            raw_response=res, error_message=None if ok else str(res.get("msg") or "PayU refund rejected"))

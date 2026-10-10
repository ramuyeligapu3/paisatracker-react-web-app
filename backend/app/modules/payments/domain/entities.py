"""Domain entities as plain dataclasses (no pydantic: domain stays framework-free).
Pydantic is used only at the HTTP boundary (schemas/)."""
import json
import uuid
from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal
from typing import Any, Dict, List, Mapping, Optional
from urllib.parse import parse_qsl

from .enums import PaymentMethod, PaymentStatus
from .money import quantize, to_minor_units
from .plans import plan_id_from_order_id


def new_payment_id() -> str:
    # 'pay_' + 20 hex = 24 chars (PayU txnid limit is 25). 80 bits of entropy.
    return f"pay_{uuid.uuid4().hex[:20]}"


@dataclass(frozen=True)
class CreatePaymentRequest:
    order_id: str
    amount: Decimal
    customer_id: str
    customer_name: str
    customer_email: str
    return_url: str
    currency: str = "INR"
    payment_id: Optional[str] = None
    customer_phone: Optional[str] = None
    payment_method: PaymentMethod = PaymentMethod.UPI
    gateway: str = "payu"
    webhook_url: Optional[str] = None
    product_info: str = "Subscription"
    idempotency_key: Optional[str] = None
    upi_app: Optional[str] = None
    metadata: Mapping[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class PaymentInitiationResult:
    status: PaymentStatus
    provider_payment_id: Optional[str] = None
    redirect_url: Optional[str] = None
    deeplink: Optional[str] = None
    qr_data: Optional[str] = None
    raw_reference: Optional[Dict[str, Any]] = None
    payload_form: Optional[Dict[str, Any]] = None  # POST-redirect fields (PayU)


@dataclass(frozen=True)
class PaymentCreation:
    payment_id: str
    order_id: str
    gateway: str
    initiation: PaymentInitiationResult
    idempotent_replay: bool = False


@dataclass(frozen=True)
class VerifyPaymentRequest:
    payment_id: str
    provider_payment_id: Optional[str] = None
    raw_data: Optional[Dict[str, Any]] = None


@dataclass(frozen=True)
class PaymentVerificationResult:
    payment_id: str
    status: PaymentStatus
    provider_payment_id: Optional[str] = None
    amount: Optional[Decimal] = None
    raw_response: Dict[str, Any] = field(default_factory=dict)
    error_code: Optional[str] = None
    error_message: Optional[str] = None


@dataclass(frozen=True)
class WebhookEnvelope:
    """Raw inbound webhook. Keeps the *raw bytes* because HMAC signatures are
    computed over them - re-serialising parsed JSON breaks verification."""
    body: bytes
    headers: Mapping[str, str]  # lower-cased keys
    content_type: str = ""
    query: Mapping[str, str] = field(default_factory=dict)

    def header(self, name: str, default: str = "") -> str:
        return self.headers.get(name.lower(), default)

    def payload(self) -> Dict[str, Any]:
        text = (self.body or b"").decode("utf-8", errors="replace")
        ctype = (self.content_type or "").lower()
        parsed: Any = None
        if text.strip():
            if "json" in ctype or text.lstrip().startswith(("{", "[")):
                try:
                    parsed = json.loads(text)
                except ValueError:
                    parsed = None
            if parsed is None:
                parsed = dict(parse_qsl(text, keep_blank_values=True))
        if not isinstance(parsed, dict) or not parsed:
            parsed = dict(self.query)
        return parsed


@dataclass(frozen=True)
class WebhookResult:
    event_type: str
    signature_valid: bool
    raw_payload: Dict[str, Any]
    payment_id: Optional[str] = None
    provider_order_ref: Optional[str] = None   # fallback lookup key
    provider_event_id: Optional[str] = None    # dedupe key for audit log
    provider_payment_id: Optional[str] = None
    status: Optional[PaymentStatus] = None     # None = informational, no transition
    amount: Optional[Decimal] = None
    refund_id: Optional[str] = None
    refund_amount: Optional[Decimal] = None
    error_code: Optional[str] = None
    error_message: Optional[str] = None


@dataclass(frozen=True)
class WebhookOutcome:
    event_type: str
    event_status: str
    payment_id: Optional[str] = None
    status: Optional[PaymentStatus] = None


@dataclass(frozen=True)
class RefundRequest:
    payment_id: str
    amount: Decimal
    currency: str = "INR"
    provider_payment_id: Optional[str] = None
    reason: Optional[str] = None
    refund_token: Optional[str] = None  # deterministic per refund attempt


@dataclass(frozen=True)
class RefundResult:
    refund_id: str
    accepted: bool
    amount: Decimal
    raw_response: Dict[str, Any] = field(default_factory=dict)
    error_message: Optional[str] = None


@dataclass(frozen=True)
class RefundOutcome:
    refund_id: str
    amount: Decimal
    record: "PaymentRecord"


@dataclass(frozen=True)
class NewPayment:
    payment_id: str
    order_id: str
    customer_id: str
    gateway: str
    amount: Decimal
    currency: str
    payment_method: str
    idempotency_key: Optional[str] = None
    metadata: Mapping[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class PaymentRecord:
    """Persistence-agnostic snapshot of a payment (never leak ORM documents)."""
    payment_id: str
    order_id: str
    customer_id: str
    gateway: str
    amount: Decimal
    currency: str
    status: PaymentStatus
    payment_method: str = "unknown"
    provider_payment_id: Optional[str] = None
    idempotency_key: Optional[str] = None
    raw_gateway_data: Optional[Dict[str, Any]] = None
    failure_code: Optional[str] = None
    failure_message: Optional[str] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    metadata: Mapping[str, Any] = field(default_factory=dict)
    refunded_minor: int = 0
    refund_ids: List[str] = field(default_factory=list)
    entitlement_state: Optional[str] = None  # None|"applied"|"revoked"
    id: Optional[str] = None

    @property
    def amount_minor(self) -> int:
        return to_minor_units(quantize(self.amount, self.currency), self.currency)

    @property
    def refundable_minor(self) -> int:
        return max(self.amount_minor - self.refunded_minor, 0)

    @property
    def plan_id(self) -> Optional[str]:
        return self.metadata.get("plan_id") or plan_id_from_order_id(self.order_id)


@dataclass(frozen=True)
class PlanInfo:
    plan_id: str
    name: str
    price: Decimal
    is_active: bool = True


@dataclass(frozen=True)
class CustomerProfile:
    customer_id: str
    name: str
    email: str
    phone: Optional[str] = None


def resolve_plan_code(order_id: str) -> Optional[str]:
    """Deprecated alias kept for old imports. Prefer PaymentRecord.plan_id."""
    return plan_id_from_order_id(order_id)

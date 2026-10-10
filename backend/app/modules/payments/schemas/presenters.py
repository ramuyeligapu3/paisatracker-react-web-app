from datetime import datetime, timedelta, timezone
from typing import Any, Dict

from ..domain.entities import PaymentRecord
from ..infrastructure.redaction import redact

_IST = timezone(timedelta(hours=5, minutes=30))


def format_ist(dt: Any) -> str:
    if not dt:
        return ""
    if isinstance(dt, str):
        try:
            dt = datetime.fromisoformat(dt.replace("Z", "+00:00"))
        except ValueError:
            return dt
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(_IST).strftime("%d %b %Y, %I:%M %p IST")


def history_item(r: PaymentRecord) -> Dict[str, Any]:
    return {
        "payment_id": r.payment_id, "order_id": r.order_id, "gateway": r.gateway,
        "provider_payment_id": r.provider_payment_id, "amount": float(r.amount),
        "currency": r.currency, "payment_method": r.payment_method, "status": r.status.value,
        "created_at": format_ist(r.created_at), "updated_at": format_ist(r.updated_at),
    }


def admin_item(r: PaymentRecord, customer) -> Dict[str, Any]:
    return {
        "id": r.id, "payment_id": r.payment_id, "order_id": r.order_id,
        "customer_id": r.customer_id,
        "customer_email": customer.email if customer else "Unknown",
        "customer_name": customer.name if customer else "Subscriber",
        "gateway": r.gateway, "provider_payment_id": r.provider_payment_id,
        "amount": float(r.amount), "currency": r.currency, "payment_method": r.payment_method,
        "status": r.status.value, "failure_message": r.failure_message,
        "refunded_amount": r.refunded_minor, "entitlement_state": r.entitlement_state,
        "raw_gateway_data": redact(r.raw_gateway_data or {}),
        "created_at": r.created_at, "updated_at": r.updated_at,
    }

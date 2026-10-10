from decimal import Decimal
from typing import Any, Dict, Optional, Tuple

from ...domain.enums import PaymentStatus
from ...domain.money import from_minor_units


def map_order_status(status: str) -> PaymentStatus:
    """An order is the unit we track. 'paid' is the only success signal; a failed
    *attempt* never fails the order because the customer may retry on it."""
    s = (status or "").lower()
    if s == "paid":
        return PaymentStatus.SUCCESS
    if s == "attempted":
        return PaymentStatus.PENDING
    return PaymentStatus.REQUIRES_ACTION  # 'created'


def money(entity: Dict[str, Any], field: str = "amount") -> Optional[Decimal]:
    val = entity.get(field)
    if val is None:
        return None
    return from_minor_units(int(val), entity.get("currency") or "INR")


def classify_event(event: str) -> Tuple[Optional[PaymentStatus], bool]:
    """-> (status or None, is_refund_event)"""
    if event in ("payment.captured", "order.paid"):
        return PaymentStatus.SUCCESS, False
    if event == "payment.authorized":
        return PaymentStatus.PENDING, False
    if event in ("refund.processed", "refund.created"):
        return None, True
    return None, False  # payment.failed, refund.failed, ... -> informational

"""Call `await ensure_payment_indexes()` once at startup (idempotent).
Equivalent mongosh commands are in docs/MODEL_CHANGES.md."""
from pymongo import ASCENDING, IndexModel

from backend.app.models.models import PaymentEventRecordModel, PaymentRecordModel


def _collection(model):
    getter = getattr(model, "get_motor_collection", None) or getattr(model, "get_pymongo_collection")
    return getter()


async def ensure_payment_indexes() -> None:
    await _collection(PaymentRecordModel).create_indexes([
        IndexModel([("payment_id", ASCENDING)], unique=True, name="uniq_payment_id"),
        IndexModel([("customer_id", ASCENDING), ("idempotency_key", ASCENDING)], unique=True,
                   name="uniq_customer_idempotency",
                   partialFilterExpression={"idempotency_key": {"$type": "string"}}),
        IndexModel([("gateway", ASCENDING), ("provider_payment_id", ASCENDING)], name="gateway_provider_id"),
        IndexModel([("status", ASCENDING), ("updated_at", ASCENDING)], name="status_updated"),
        IndexModel([("customer_id", ASCENDING), ("created_at", -1)], name="customer_created"),
    ])
    await _collection(PaymentEventRecordModel).create_indexes([
        IndexModel([("gateway", ASCENDING), ("event_key", ASCENDING)], unique=True, name="uniq_gateway_event",
                   partialFilterExpression={"event_key": {"$type": "string"}}),  # legacy rows have no key
        IndexModel([("payment_id", ASCENDING)], name="event_payment"),
    ])

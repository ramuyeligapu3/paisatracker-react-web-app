"""Beanie/MongoDB implementation of PaymentRepositoryPort.

The ONLY module (with infrastructure/app_adapters.py) that touches ORM models.
All state changes are single-document atomic updates with a status guard, so
concurrent webhooks / verifies / workers cannot corrupt a payment.

Requires the model + index changes in docs/MODEL_CHANGES.md.
"""
from datetime import datetime
from decimal import Decimal
from typing import Any, AbstractSet, Dict, List, Optional

from beanie import UpdateResponse
from pymongo.errors import DuplicateKeyError

from backend.app.models.models import PaymentEventRecordModel, PaymentRecordModel

from ..domain.clock import utcnow
from ..domain.entities import NewPayment, PaymentRecord
from ..domain.enums import OPEN_STATUSES, PaymentStatus
from ..domain.exceptions import DuplicateIdempotencyKeyError, PaymentError
from ..domain.ports import PaymentRepositoryPort

_NEW = UpdateResponse.NEW_DOCUMENT


def _status(value: Any) -> PaymentStatus:
    return PaymentStatus(getattr(value, "value", value))


def to_record(doc: Any) -> PaymentRecord:
    return PaymentRecord(
        id=str(getattr(doc, "id", "") or "") or None,
        payment_id=doc.payment_id, order_id=doc.order_id, customer_id=str(doc.customer_id),
        gateway=doc.gateway, amount=Decimal(str(doc.amount)), currency=doc.currency or "INR",
        status=_status(doc.status), payment_method=str(getattr(doc.payment_method, "value", doc.payment_method) or "unknown"),
        provider_payment_id=doc.provider_payment_id, idempotency_key=doc.idempotency_key,
        raw_gateway_data=getattr(doc, "raw_gateway_data", None),
        failure_code=getattr(doc, "failure_code", None), failure_message=getattr(doc, "failure_message", None),
        created_at=getattr(doc, "created_at", None), updated_at=getattr(doc, "updated_at", None),
        metadata=dict(getattr(doc, "metadata", None) or {}),
        refunded_minor=int(getattr(doc, "refunded_minor", 0) or 0),
        refund_ids=list(getattr(doc, "refund_ids", None) or []),
        entitlement_state=getattr(doc, "entitlement_state", None),
    )


def _opt(doc: Optional[Any]) -> Optional[PaymentRecord]:
    return to_record(doc) if doc else None


def _extract_payment_method(raw: Dict[str, Any]) -> Optional[str]:
    if not raw or not isinstance(raw, dict):
        return None

    target_dict = dict(raw)
    # PayU S2S verify payload nested inside transaction_details
    txns = raw.get("transaction_details")
    if isinstance(txns, dict) and txns:
        txn = next(iter(txns.values()), {})
        if isinstance(txn, dict):
            target_dict.update(txn)
    # Razorpay webhook payload nested inside payload.payment.entity
    elif isinstance(raw.get("payload"), dict):
        p_obj = raw["payload"].get("payment") or {}
        if isinstance(p_obj, dict):
            entity = p_obj.get("entity") or {}
            if isinstance(entity, dict):
                target_dict.update(entity)

    # PayU mode check ("mode": "CC", "DC", "NB", "UPI", "WALLET", "MW")
    mode = str(target_dict.get("mode") or target_dict.get("payment_mode") or "").upper().strip()
    if mode in ("CC", "DC", "CARD", "CREDITCARD", "DEBITCARD"):
        return "card"
    if mode in ("NB", "NETBANKING", "NET_BANKING"):
        return "netbanking"
    if mode in ("UPI", "UPI_INTENT", "TEZ"):
        return "upi"
    if mode in ("WALLET", "MW", "CASH", "PAYTM", "PHONEPE", "AMAZONPAY", "MOBIKWIK", "FREECHARGE", "OLAMONEY", "AIRTELMONEY"):
        return "wallet"

    # Razorpay method check ("method": "card", "netbanking", "upi", "wallet")
    method = str(target_dict.get("method") or (target_dict.get("pay") or {}).get("method") or "").lower().strip()
    if method in ("card", "credit_card", "debit_card"):
        return "card"
    if method in ("netbanking", "nb"):
        return "netbanking"
    if method in ("upi",):
        return "upi"
    if method in ("wallet", "paytm", "phonepe", "amazonpay"):
        return "wallet"

    return None


class PaymentRepository(PaymentRepositoryPort):
    async def create(self, new: NewPayment) -> PaymentRecord:
        doc = PaymentRecordModel(
            payment_id=new.payment_id, order_id=new.order_id, customer_id=new.customer_id,
            gateway=new.gateway, amount=new.amount, currency=new.currency,
            payment_method=new.payment_method, status=PaymentStatus.CREATED,
            idempotency_key=new.idempotency_key, metadata=dict(new.metadata),
            refunded_minor=0, refund_ids=[],
        )
        try:
            await doc.insert()
        except DuplicateKeyError as exc:
            if "idempotency" in str(exc):
                raise DuplicateIdempotencyKeyError("Duplicate idempotency key") from exc
            raise PaymentError(f"Payment {new.payment_id} already exists") from exc
        return to_record(doc)

    async def get(self, payment_id: str) -> Optional[PaymentRecord]:
        return _opt(await PaymentRecordModel.find_one({"payment_id": payment_id}))

    async def get_by_idempotency_key(self, customer_id: str, key: str) -> Optional[PaymentRecord]:
        if not key:
            return None
        return _opt(await PaymentRecordModel.find_one(
            {"customer_id": str(customer_id), "idempotency_key": key}))

    async def get_by_provider_payment_id(self, gateway: str, provider_payment_id: str) -> Optional[PaymentRecord]:
        return _opt(await PaymentRecordModel.find_one(
            {"gateway": gateway, "provider_payment_id": provider_payment_id}))

    async def transition(
        self, payment_id: str, target: PaymentStatus, *, allowed_from: AbstractSet[PaymentStatus],
        provider_payment_id: Optional[str] = None, raw_gateway_data: Optional[Dict[str, Any]] = None,
        failure_code: Optional[str] = None, failure_message: Optional[str] = None,
    ) -> Optional[PaymentRecord]:
        fields: Dict[str, Any] = {"status": target.value, "updated_at": utcnow()}
        if provider_payment_id:
            fields["provider_payment_id"] = provider_payment_id
        if raw_gateway_data is not None:
            fields["raw_gateway_data"] = raw_gateway_data
            actual_mode = _extract_payment_method(raw_gateway_data)
            if actual_mode:
                fields["payment_method"] = actual_mode
        if failure_code:
            fields["failure_code"] = failure_code
        if failure_message:
            fields["failure_message"] = failure_message
        doc = await PaymentRecordModel.find_one(
            {"payment_id": payment_id, "status": {"$in": [s.value for s in allowed_from]}}
        ).update({"$set": fields}, response_type=_NEW)
        return _opt(doc)

    async def set_gateway_reference(self, payment_id: str, *, provider_payment_id: Optional[str] = None,
                                    raw_gateway_data: Optional[Dict[str, Any]] = None) -> Optional[PaymentRecord]:
        fields: Dict[str, Any] = {"updated_at": utcnow()}
        if provider_payment_id:
            fields["provider_payment_id"] = provider_payment_id
        if raw_gateway_data is not None:
            fields["raw_gateway_data"] = raw_gateway_data
            actual_mode = _extract_payment_method(raw_gateway_data)
            if actual_mode:
                fields["payment_method"] = actual_mode
        return _opt(await PaymentRecordModel.find_one({"payment_id": payment_id}).update(
            {"$set": fields}, response_type=_NEW))


    async def record_refund(self, payment_id: str, refund_id: str, amount_minor: int) -> Optional[PaymentRecord]:
        doc = await PaymentRecordModel.find_one(
            {"payment_id": payment_id, "refund_ids": {"$ne": refund_id}}
        ).update({"$inc": {"refunded_minor": amount_minor}, "$push": {"refund_ids": refund_id},
                  "$set": {"updated_at": utcnow()}}, response_type=_NEW)
        return _opt(doc)

    async def log_event(self, *, payment_id: str, gateway: str, event_type: str, event_key: str,
                        payload: Dict[str, Any], signature_valid: bool, event_status: str) -> bool:
        from ..infrastructure.redaction import redact
        try:
            await PaymentEventRecordModel(
                payment_id=payment_id, gateway=gateway, event_type=event_type,
                event_key=event_key, event_status=event_status,
                signature_valid=signature_valid, payload=redact(payload), processed=True,
            ).insert()
            return True
        except DuplicateKeyError:
            return False

    async def set_entitlement_state(self, payment_id: str, state: str) -> None:
        await PaymentRecordModel.find_one({"payment_id": payment_id}).update(
            {"$set": {"entitlement_state": state}})

    async def find_stale_open(self, *, updated_before: datetime, limit: int) -> List[PaymentRecord]:
        docs = await PaymentRecordModel.find({
            "status": {"$in": [s.value for s in OPEN_STATUSES]},
            "updated_at": {"$lt": updated_before},
        }).sort("+updated_at").limit(limit).to_list()
        return [to_record(d) for d in docs]

    async def find_entitlement_pending(self, *, updated_after: datetime, updated_before: datetime,
                                       limit: int) -> List[PaymentRecord]:
        docs = await PaymentRecordModel.find({
            "updated_at": {"$gte": updated_after, "$lt": updated_before},
            "$or": [
                {"status": "success", "entitlement_state": {"$ne": "applied"}},
                {"status": "refunded", "entitlement_state": {"$ne": "revoked"}},
            ],
        }).sort("+updated_at").limit(limit).to_list()
        return [to_record(d) for d in docs]

    async def list_by_customer(self, customer_id: str, limit: int = 50) -> List[PaymentRecord]:
        cid = str(customer_id)
        # legacy rows may hold customer_id as ObjectId or str
        docs = await PaymentRecordModel.find(
            {"$or": [{"customer_id": cid}, {"customer_id": customer_id}]}
        ).sort("-created_at").limit(limit).to_list()
        return [to_record(d) for d in docs]

    @staticmethod
    def _filter(status: Optional[str]) -> Dict[str, Any]:
        return {"status": status.strip().lower()} if status and status.strip() else {}

    async def list_all(self, page: int = 1, limit: int = 20, status: Optional[str] = None) -> List[PaymentRecord]:
        page, limit = max(page, 1), min(max(limit, 1), 100)
        docs = await PaymentRecordModel.find(self._filter(status)).sort("-created_at") \
            .skip((page - 1) * limit).limit(limit).to_list()
        return [to_record(d) for d in docs]

    async def count_all(self, status: Optional[str] = None) -> int:
        return await PaymentRecordModel.find(self._filter(status)).count()

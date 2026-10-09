# backend/app/modules/payments/adapters/outbound/persistence/payment_repository.py
from typing import Optional, List, Dict, Any
from datetime import datetime
from decimal import Decimal
from backend.app.models.models import PaymentRecordModel, PaymentEventRecordModel
from ....domain.value_objects.enums import PaymentStatus

class PaymentRepository:
    """
    MongoDB / Beanie Repository for storing and retrieving Payment records and audit events.
    """
    async def create(
        self,
        payment_id: str,
        order_id: str,
        customer_id: str,
        gateway: str,
        amount: Decimal,
        currency: str,
        payment_method: str,
        idempotency_key: Optional[str] = None,
        integration_id: Optional[str] = None
    ) -> PaymentRecordModel:
        record = PaymentRecordModel(
            payment_id=payment_id,
            order_id=order_id,
            customer_id=customer_id,
            gateway=gateway.lower(),
            integration_id=integration_id,
            amount=amount,
            currency=currency,
            payment_method=payment_method,
            status=PaymentStatus.CREATED,
            idempotency_key=idempotency_key
        )
        await record.insert()
        return record

    async def get_by_id(self, payment_id: str) -> Optional[PaymentRecordModel]:
        return await PaymentRecordModel.find_one(PaymentRecordModel.payment_id == payment_id)

    async def get_by_idempotency_key(self, idempotency_key: str) -> Optional[PaymentRecordModel]:
        if not idempotency_key:
            return None
        return await PaymentRecordModel.find_one(PaymentRecordModel.idempotency_key == idempotency_key)

    async def update_provider_reference(
        self,
        payment_id: str,
        provider_payment_id: Optional[str],
        status: PaymentStatus,
        raw_reference: Optional[Dict[str, Any]] = None
    ) -> Optional[PaymentRecordModel]:
        record = await self.get_by_id(payment_id)
        if record:
            record.provider_payment_id = provider_payment_id
            record.status = status
            if raw_reference:
                record.raw_gateway_data = raw_reference
            record.updated_at = datetime.utcnow()
            await record.save()
        return record

    async def update_status(
        self,
        payment_id: str,
        status: PaymentStatus,
        failure_code: Optional[str] = None,
        failure_message: Optional[str] = None
    ) -> Optional[PaymentRecordModel]:
        record = await self.get_by_id(payment_id)
        if record:
            record.status = status
            if failure_code:
                record.failure_code = failure_code
            if failure_message:
                record.failure_message = failure_message
            record.updated_at = datetime.utcnow()
            await record.save()
        return record

    async def log_event(
        self,
        payment_id: str,
        gateway: str,
        event_type: str,
        payload: Dict[str, Any],
        signature_valid: bool = True,
        event_status: str = "received"
    ) -> PaymentEventRecordModel:
        event = PaymentEventRecordModel(
            payment_id=payment_id,
            gateway=gateway,
            event_type=event_type,
            event_status=event_status,
            signature_valid=signature_valid,
            payload=payload,
            processed=True
        )
        await event.insert()
        return event

    async def get_by_customer_id(self, customer_id: str, limit: int = 50) -> List[PaymentRecordModel]:
        cid_str = str(customer_id)
        return await PaymentRecordModel.find(
            {"$or": [{"customer_id": cid_str}, {"customer_id": customer_id}]}
        ).sort(-PaymentRecordModel.created_at).limit(limit).to_list()

    async def get_all_payments(self, page: int = 1, limit: int = 20, status: Optional[str] = None) -> List[PaymentRecordModel]:
        query = PaymentRecordModel.find()
        if status and status.strip():
            query = PaymentRecordModel.find(PaymentRecordModel.status == status.strip().lower())
        skip = (page - 1) * limit
        return await query.sort(-PaymentRecordModel.created_at).skip(skip).limit(limit).to_list()

    async def count_all_payments(self, status: Optional[str] = None) -> int:
        if status and status.strip():
            return await PaymentRecordModel.find(PaymentRecordModel.status == status.strip().lower()).count()
        return await PaymentRecordModel.find_all().count()

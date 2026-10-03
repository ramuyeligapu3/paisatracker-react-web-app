from typing import Optional, List, Dict, Any
from datetime import datetime
from decimal import Decimal
from backend.app.models.models import PaymentRecordModel, PaymentEventRecordModel
from ..domain.enums import PaymentStatus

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
        signature_valid: bool = True
    ) -> PaymentEventRecordModel:
        event = PaymentEventRecordModel(
            payment_id=payment_id,
            gateway=gateway,
            event_type=event_type,
            signature_valid=signature_valid,
            payload=payload,
            processed=True
        )
        await event.insert()
        return event

    async def get_events_for_payment(self, payment_id: str) -> List[PaymentEventRecordModel]:
        return await PaymentEventRecordModel.find(
            PaymentEventRecordModel.payment_id == payment_id
        ).to_list()

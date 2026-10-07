import uuid
from typing import Dict, Any, Optional
from ..domain.entities import (
    CreatePaymentRequest,
    PaymentInitiationResult,
    VerifyPaymentRequest,
    PaymentVerificationResult,
    WebhookResult,
    RefundRequest,
    RefundResult
)
from ..domain.enums import PaymentStatus
from ..domain.exceptions import DuplicateIdempotencyKeyError, PaymentError
from ..domain.state_machine import PaymentStateMachine
from ..infrastructure.registry import PaymentGatewayRegistry
from ..repositories.payment_repository import PaymentRepository

class PaymentService:
    """
    Provider-Independent Payment Application Service.
    Orchestrates domain workflows, idempotency, state transitions, and database persistence.
    Contains NO gateway-specific 'if gateway == payu' conditionals.
    """
    def __init__(
        self,
        gateway_registry: PaymentGatewayRegistry,
        payment_repository: PaymentRepository
    ):
        self.registry = gateway_registry
        self.repository = payment_repository

    async def create_payment(
        self,
        request: CreatePaymentRequest
    ) -> PaymentInitiationResult:
        # 1. Idempotency check
        if request.idempotency_key:
            existing = await self.repository.get_by_idempotency_key(request.idempotency_key)
            if existing:
                # Return existing transaction initiation details
                return PaymentInitiationResult(
                    provider_payment_id=existing.provider_payment_id,
                    status=PaymentStatus(existing.status),
                    redirect_url=existing.raw_gateway_data.get("redirect_url") if existing.raw_gateway_data else None,
                    deeplink=existing.raw_gateway_data.get("deeplink") if existing.raw_gateway_data else None,
                    qr_data=existing.raw_gateway_data.get("qr_data") if existing.raw_gateway_data else None,
                    raw_reference=existing.raw_gateway_data
                )

        # Assign payment_id if not present
        if not request.payment_id:
            request.payment_id = f"pay_{uuid.uuid4().hex[:12]}"

        # 2. Get gateway adapter loaded dynamically from DB (IntegrationSettingsModel)
        from ..infrastructure.factory import load_gateway_from_db
        gateway = await load_gateway_from_db(request.gateway)

        # 3. Create database record in CREATED state
        await self.repository.create(
            payment_id=request.payment_id,
            order_id=request.order_id,
            customer_id=request.customer_id,
            gateway=request.gateway,
            amount=request.amount,
            currency=request.currency,
            payment_method=request.payment_method.value,
            idempotency_key=request.idempotency_key
        )

        # 4. Invoke gateway adapter
        result = await gateway.create_payment(request)

        # 5. Transition state & update repository reference
        PaymentStateMachine.validate_transition(PaymentStatus.CREATED, result.status)
        await self.repository.update_provider_reference(
            payment_id=request.payment_id,
            provider_payment_id=result.provider_payment_id,
            status=result.status,
            raw_reference=result.raw_reference
        )

        return result

    async def verify_payment(
        self,
        request: VerifyPaymentRequest
    ) -> PaymentVerificationResult:
        payment = await self.repository.get_by_id(request.payment_id)
        if not payment:
            raise PaymentError(f"Payment with ID {request.payment_id} not found.")

        if not request.provider_payment_id and getattr(payment, 'provider_payment_id', None):
            request.provider_payment_id = payment.provider_payment_id

        from ..infrastructure.factory import load_gateway_from_db
        gateway = await load_gateway_from_db(payment.gateway)
        result = await gateway.verify_payment(request)

        # Validate state machine transition before updating status
        current_status = PaymentStatus(payment.status)
        if current_status != result.status:
            PaymentStateMachine.validate_transition(current_status, result.status)
            await self.repository.update_status(
                payment_id=request.payment_id,
                status=result.status,
                failure_code=getattr(result, "error_code", None),
                failure_message=getattr(result, "error_message", None)
            )

        return result

    async def process_webhook(
        self,
        gateway_name: str,
        payload: Dict[str, Any],
        headers: Dict[str, Any]
    ) -> WebhookResult:
        from ..infrastructure.factory import load_gateway_from_db
        gateway = await load_gateway_from_db(gateway_name)
        
        # Gateway handles signature verification & normalizing payload
        result = await gateway.process_webhook(payload, headers)

        # Audit log webhook event
        await self.repository.log_event(
            payment_id=result.payment_id,
            gateway=gateway_name,
            event_type=result.event_type,
            payload=payload,
            signature_valid=result.signature_valid
        )

        payment = await self.repository.get_by_id(result.payment_id)
        if payment:
            current_status = PaymentStatus(payment.status)
            # Idempotent webhook state transition check
            if current_status != result.status and PaymentStateMachine.can_transition(current_status, result.status):
                await self.repository.update_status(
                    payment_id=result.payment_id,
                    status=result.status
                )

        return result

    async def refund_payment(
        self,
        request: RefundRequest
    ) -> RefundResult:
        payment = await self.repository.get_by_id(request.payment_id)
        if not payment:
            raise PaymentError(f"Payment with ID {request.payment_id} not found.")

        current_status = PaymentStatus(payment.status)
        PaymentStateMachine.validate_transition(current_status, PaymentStatus.REFUNDED)

        from ..infrastructure.factory import load_gateway_from_db
        gateway = await load_gateway_from_db(payment.gateway)
        if not request.provider_payment_id and getattr(payment, 'provider_payment_id', None):
            request.provider_payment_id = payment.provider_payment_id
        result = await gateway.refund_payment(request)

        if result.status == PaymentStatus.REFUNDED:
            await self.repository.update_status(
                payment_id=request.payment_id,
                status=PaymentStatus.REFUNDED
            )

        return result

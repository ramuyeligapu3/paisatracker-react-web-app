# backend/app/modules/payments/application/services/payment_orchestrator.py
from typing import Dict, Any, Optional
from ...domain.entities.payment import (
    CreatePaymentRequest,
    PaymentInitiationResult,
    VerifyPaymentRequest,
    PaymentVerificationResult,
    WebhookResult,
    RefundRequest,
    RefundResult
)
from ...domain.value_objects.enums import PaymentStatus
from ...domain.errors import InvalidPaymentStateError, PaymentError
from ...domain.state_machines.payment_state_machine import PaymentStateMachine
from ...adapters.outbound.persistence.payment_repository import PaymentRepository
from ..commands.payment_commands import (
    CreatePaymentCommand,
    VerifyPaymentCommand,
    ProcessWebhookCommand,
    RefundPaymentCommand
)
from .payment_service import PaymentService

class PaymentOrchestrator:
    """
    Application Orchestrator implementing CQRS / Use Case handlers.
    Delegates domain state transitions and persistence calls.
    """
    def __init__(self, payment_service: PaymentService):
        self.payment_service = payment_service
        self.repository = payment_service.repository

    async def execute_create_payment(self, cmd: CreatePaymentCommand) -> PaymentInitiationResult:
        return await self.payment_service.create_payment(cmd.request)

    async def execute_verify_payment(self, cmd: VerifyPaymentCommand) -> PaymentVerificationResult:
        return await self.payment_service.verify_payment(cmd.request)

    async def execute_process_webhook(self, cmd: ProcessWebhookCommand) -> WebhookResult:
        from ...bootstrap.provider_factory import load_gateway_from_db
        gateway_adapter = await load_gateway_from_db(cmd.gateway_name)

        result = await gateway_adapter.process_webhook(
            payload=cmd.payload,
            headers=cmd.headers,
            raw_body=cmd.raw_body
        )

        await self.repository.log_event(
            payment_id=result.payment_id,
            gateway=cmd.gateway_name,
            event_type=result.event_type,
            payload=cmd.payload,
            signature_valid=result.signature_valid
        )

        payment = await self.repository.get_by_id(result.payment_id)
        if payment:
            current_status = PaymentStatus(payment.status)
            if current_status != result.status and PaymentStateMachine.can_transition(current_status, result.status):
                await self.repository.update_status(
                    payment_id=result.payment_id,
                    status=result.status
                )
            await self.payment_service.sync_user_subscription(payment_id=result.payment_id, status=result.status)

        return result

    async def execute_refund_payment(self, cmd: RefundPaymentCommand) -> RefundResult:
        return await self.payment_service.refund_payment(cmd.request)

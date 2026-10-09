# backend/app/modules/payments/application/services/payment_service.py
import uuid
from typing import Dict, Any, Optional
from ...domain.entities.payment import (
    CreatePaymentRequest,
    PaymentInitiationResult,
    VerifyPaymentRequest,
    PaymentVerificationResult,
    WebhookResult,
    RefundRequest,
    RefundResult,
    resolve_plan_code
)
from ...domain.value_objects.enums import PaymentStatus
from ...domain.errors import DuplicateIdempotencyKeyError, PaymentError
from ...domain.state_machines.payment_state_machine import PaymentStateMachine
from ...bootstrap.provider_factory import PaymentGatewayRegistry
from ...adapters.outbound.persistence.payment_repository import PaymentRepository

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
                return PaymentInitiationResult(
                    provider_payment_id=existing.provider_payment_id,
                    status=PaymentStatus(existing.status),
                    redirect_url=existing.raw_gateway_data.get("redirect_url") if existing.raw_gateway_data else None,
                    deeplink=existing.raw_gateway_data.get("deeplink") if existing.raw_gateway_data else None,
                    qr_data=existing.raw_gateway_data.get("qr_data") if existing.raw_gateway_data else None,
                    raw_reference=existing.raw_gateway_data
                )

        if not request.payment_id:
            request.payment_id = f"pay_{uuid.uuid4().hex[:12]}"

        # 2. Get gateway adapter loaded dynamically from DB (IntegrationSettingsModel)
        from ...bootstrap.provider_factory import load_gateway_from_db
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

        from ...bootstrap.provider_factory import load_gateway_from_db
        gateway = await load_gateway_from_db(payment.gateway)
        result = await gateway.verify_payment(request)

        current_status = PaymentStatus(payment.status)
        if current_status != result.status:
            PaymentStateMachine.validate_transition(current_status, result.status)
            await self.repository.update_status(
                payment_id=request.payment_id,
                status=result.status,
                failure_code=getattr(result, "error_code", None),
                failure_message=getattr(result, "error_message", None)
            )

        await self.sync_user_subscription(payment_id=request.payment_id, status=result.status)

        return result

    async def process_webhook(
        self,
        gateway_name: str,
        payload: Dict[str, Any],
        headers: Dict[str, Any],
        raw_body: Optional[bytes] = None
    ) -> WebhookResult:
        from ...bootstrap.provider_factory import load_gateway_from_db
        gateway = await load_gateway_from_db(gateway_name)
        
        result = await gateway.process_webhook(payload, headers, raw_body=raw_body)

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
            if current_status != result.status and PaymentStateMachine.can_transition(current_status, result.status):
                await self.repository.update_status(
                    payment_id=result.payment_id,
                    status=result.status
                )
            await self.sync_user_subscription(payment_id=result.payment_id, status=result.status)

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

        from ...bootstrap.provider_factory import load_gateway_from_db
        gateway = await load_gateway_from_db(payment.gateway)
        if not request.provider_payment_id and getattr(payment, 'provider_payment_id', None):
            request.provider_payment_id = payment.provider_payment_id
        result = await gateway.refund_payment(request)

        if result.status == PaymentStatus.REFUNDED:
            await self.repository.update_status(
                payment_id=request.payment_id,
                status=PaymentStatus.REFUNDED
            )
            await self.sync_user_subscription(payment_id=request.payment_id, status=PaymentStatus.REFUNDED)

        return result

    async def sync_user_subscription(self, payment_id: str, status: PaymentStatus) -> None:
        """
        Centralized Subscription Plan Synchronizer (Domain Service).
        Upgrades user plan upon SUCCESS, or reverts to 'free' upon FAILED/REFUNDED.
        Idempotent and thread-safe.
        """
        try:
            payment_rec = await self.repository.get_by_id(payment_id)
            if not payment_rec or not payment_rec.customer_id:
                return

            from backend.app.models.models import UserModel, PlanModel

            user = await UserModel.get(payment_rec.customer_id)
            if not user:
                return

            status_val = status.value if hasattr(status, "value") else str(status)

            if status_val == "success":
                plan_code = resolve_plan_code(payment_rec.order_id)
                plan_doc = await PlanModel.find_one(PlanModel.plan_id == plan_code)
                if not plan_doc:
                    base_plan = plan_code.split('_')[0]
                    plan_doc = await PlanModel.find_one(PlanModel.plan_id == base_plan)

                user.plan_id = plan_code
                user.plan_name = plan_doc.name if plan_doc else plan_code.replace('_', ' ').title()
                await user.save()
                print(f"🎉 [SUBSCRIPTION SYNC] User {user.id} upgraded to {user.plan_name} ({user.plan_id})")

            elif status_val in ("failed", "refunded"):
                user.plan_id = "free"
                user.plan_name = "Free"
                await user.save()
                print(f"⚠️ [SUBSCRIPTION SYNC] User {user.id} reverted to Free ({status_val})")
        except Exception as e:
            print(f"❌ [SUBSCRIPTION SYNC ERROR]: {e}")

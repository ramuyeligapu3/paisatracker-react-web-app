"""Provider-independent payment orchestration.

Invariants
  * No `if gateway == ...` anywhere; providers are reached through ports.
  * Every status change goes through one pipeline (_apply_observation) used by
    verify, webhook, callback and reconciliation -> identical rules everywhere.
  * Status writes are atomic compare-and-set; side effects fire only for the
    caller that actually won the transition (exactly-once publish).
  * Gateway-observed amount must equal the stored amount before SUCCESS.
"""
import hashlib
import logging
import time
from dataclasses import replace
from decimal import Decimal
from typing import Any, Dict, Optional

from ..domain.entities import (
    CreatePaymentRequest, NewPayment, PaymentCreation, PaymentInitiationResult,
    PaymentRecord, RefundOutcome, RefundRequest, VerifyPaymentRequest,
    WebhookEnvelope, WebhookOutcome, new_payment_id,
)
from ..domain.enums import (
    FAILURE_STATUSES, REFUND_STATUSES, REFUNDABLE_STATUSES, PaymentStatus,
)
from ..domain.events import PaymentFailed, PaymentRefunded, PaymentSucceeded
from ..domain.exceptions import (
    DuplicateIdempotencyKeyError, InvalidPaymentStateError, PaymentAmountMismatchError,
    PaymentError, PaymentGatewayError, PaymentNotFoundError, PaymentValidationError,
    RefundNotAllowedError,
)
from ..domain.money import amounts_equal, from_minor_units, to_minor_units
from ..domain.ports import EventPublisher, GatewayResolver, PaymentRepositoryPort
from ..domain.state_machine import PaymentStateMachine as SM

log = logging.getLogger("payments.service")

_REFRESH_MIN_INTERVAL = 5.0  # seconds; protects gateways from client polling


class PaymentService:
    def __init__(self, gateways: GatewayResolver, repository: PaymentRepositoryPort,
                 events: EventPublisher):
        self._gateways = gateways
        self._repo = repository
        self._events = events
        self._last_refresh: Dict[str, float] = {}

    @property
    def repository(self) -> PaymentRepositoryPort:
        return self._repo

    # ------------------------------------------------------------------ create
    async def create_payment(self, request: CreatePaymentRequest) -> PaymentCreation:
        try:
            if request.amount <= 0:
                raise ValueError("Amount must be positive")
            to_minor_units(request.amount, request.currency)
        except ValueError as exc:
            raise PaymentValidationError(str(exc), code="invalid_amount") from exc

        key = request.idempotency_key
        if key:
            existing = await self._repo.get_by_idempotency_key(request.customer_id, key)
            if existing:
                return self._replay(existing, request)

        request = replace(request, payment_id=request.payment_id or new_payment_id())
        gateway = await self._gateways.get(request.gateway)  # fail before writing anything

        try:
            await self._repo.create(NewPayment(
                payment_id=request.payment_id, order_id=request.order_id,
                customer_id=request.customer_id, gateway=request.gateway.lower().strip(),
                amount=request.amount, currency=request.currency,
                payment_method=request.payment_method.value,
                idempotency_key=key, metadata=dict(request.metadata),
            ))
        except DuplicateIdempotencyKeyError:
            existing = key and await self._repo.get_by_idempotency_key(request.customer_id, key)
            if existing:  # lost the race against a concurrent identical request
                return self._replay(existing, request)
            raise

        try:
            result = await gateway.create_payment(request)
            SM.validate_transition(PaymentStatus.CREATED, result.status)
        except Exception as exc:
            await self._mark_creation_failed(request.payment_id, exc)
            if isinstance(exc, PaymentError):
                raise
            log.exception("gateway_create_unexpected payment_id=%s", request.payment_id)
            raise PaymentGatewayError("Unexpected gateway failure", code="gateway_error") from exc

        updated = await self._repo.transition(
            request.payment_id, result.status, allowed_from={PaymentStatus.CREATED},
            provider_payment_id=result.provider_payment_id,
            raw_gateway_data=result.raw_reference,
        )
        if updated is None:  # already advanced by an early webhook: keep references only
            await self._repo.set_gateway_reference(
                request.payment_id, provider_payment_id=result.provider_payment_id,
                raw_gateway_data=result.raw_reference)
        log.info("payment_created payment_id=%s gateway=%s status=%s",
                 request.payment_id, request.gateway, result.status.value)
        return PaymentCreation(request.payment_id, request.order_id, request.gateway, result)

    def _replay(self, existing: PaymentRecord, request: CreatePaymentRequest) -> PaymentCreation:
        same = (
            existing.gateway == request.gateway.lower().strip()
            and existing.currency == request.currency
            and amounts_equal(existing.amount, request.amount, request.currency)
            and (existing.metadata or {}).get("plan_id") == request.metadata.get("plan_id")
        )
        if not same:
            raise DuplicateIdempotencyKeyError(
                "Idempotency-Key was already used with different parameters")
        raw = existing.raw_gateway_data or {}
        init = PaymentInitiationResult(
            status=existing.status, provider_payment_id=existing.provider_payment_id,
            redirect_url=raw.get("redirect_url"), deeplink=raw.get("deeplink"),
            qr_data=raw.get("qr_data"), raw_reference=raw or None,
            payload_form=raw.get("form_params"),
        )
        return PaymentCreation(existing.payment_id, existing.order_id, existing.gateway,
                               init, idempotent_replay=True)

    async def _mark_creation_failed(self, payment_id: str, exc: Exception) -> None:
        try:
            await self._repo.transition(
                payment_id, PaymentStatus.FAILED, allowed_from={PaymentStatus.CREATED},
                failure_code=getattr(exc, "code", "gateway_error"),
                failure_message=str(exc)[:500])
        except Exception:  # noqa: BLE001 - never mask the original error
            log.exception("mark_creation_failed_error payment_id=%s", payment_id)

    # ------------------------------------------------------------------- read
    async def get_payment(self, payment_id: str, *, customer_id: Optional[str] = None) -> PaymentRecord:
        record = await self._repo.get(payment_id)
        # 404 (not 403) for foreign payments: do not leak existence.
        if record is None or (customer_id is not None and record.customer_id != str(customer_id)):
            raise PaymentNotFoundError(f"Payment {payment_id} not found")
        return record

    async def refresh_status(self, payment_id: str, *, customer_id: Optional[str] = None) -> PaymentRecord:
        """Polling endpoint backend: DB first, throttled S2S check only if undecided."""
        record = await self.get_payment(payment_id, customer_id=customer_id)
        if record.status not in (PaymentStatus.PENDING, PaymentStatus.REQUIRES_ACTION):
            return record
        now = time.monotonic()
        if now - self._last_refresh.get(payment_id, 0.0) < _REFRESH_MIN_INTERVAL:
            return record
        if len(self._last_refresh) > 10_000:
            self._last_refresh.clear()
        self._last_refresh[payment_id] = now
        try:
            return await self.verify_payment(VerifyPaymentRequest(payment_id=payment_id))
        except PaymentError as exc:
            log.warning("refresh_failed payment_id=%s code=%s", payment_id, exc.code)
            return await self._repo.get(payment_id) or record

    # ----------------------------------------------------------------- verify
    async def verify_payment(self, request: VerifyPaymentRequest) -> PaymentRecord:
        record = await self.get_payment(request.payment_id)
        if not record.status.is_open:
            return record  # decided already: nothing to ask the gateway
        gateway = await self._gateways.get(record.gateway)
        # provider id always comes from our DB - never from the client
        result = await gateway.verify_payment(replace(
            request, provider_payment_id=record.provider_payment_id))
        return await self._apply_observation(
            record, result.status, amount=result.amount,
            provider_payment_id=result.provider_payment_id,
            raw_gateway_data=result.raw_response,
            failure_code=result.error_code, failure_message=result.error_message,
            source="verify")

    async def expire_payment(self, payment_id: str) -> PaymentRecord:
        record = await self.get_payment(payment_id)
        return await self._apply_observation(record, PaymentStatus.EXPIRED, source="expiry")

    # ---------------------------------------------------------------- webhook
    async def process_webhook(self, gateway_name: str, envelope: WebhookEnvelope) -> WebhookOutcome:
        gateway = await self._gateways.get(gateway_name)
        result = await gateway.parse_webhook(envelope)  # raises PaymentVerificationError

        record = await self._repo.get(result.payment_id) if result.payment_id else None
        if record is None and result.provider_order_ref:
            record = await self._repo.get_by_provider_payment_id(
                gateway_name.lower().strip(), result.provider_order_ref)

        event_status = "ignored_unmatched"
        if record is not None:
            try:
                if result.refund_id and result.refund_amount is not None:
                    record = await self._apply_refund(record, result.refund_id, result.refund_amount)
                else:
                    record = await self._apply_observation(
                        record, result.status, amount=result.amount,
                        provider_payment_id=result.provider_payment_id,
                        raw_gateway_data=result.raw_payload,
                        failure_code=result.error_code, failure_message=result.error_message,
                        source="webhook")
                event_status = "processed"
            except PaymentAmountMismatchError:
                event_status = "rejected_amount_mismatch"

        # Processing is idempotent, so audit-logging *after* it is safe: a crash
        # in between just means the gateway redelivers and we re-run harmlessly.
        event_key = result.provider_event_id or hashlib.sha256(envelope.body or b"").hexdigest()[:40]
        await self._repo.log_event(
            payment_id=(record.payment_id if record else result.payment_id) or "unmatched",
            gateway=gateway_name.lower().strip(), event_type=result.event_type,
            event_key=event_key, payload=result.raw_payload,
            signature_valid=result.signature_valid, event_status=event_status)
        return WebhookOutcome(result.event_type, event_status,
                              record.payment_id if record else result.payment_id,
                              record.status if record else None)

    # ----------------------------------------------------------------- refund
    async def refund_payment(self, request: RefundRequest) -> RefundOutcome:
        record = await self.get_payment(request.payment_id)
        if record.status not in REFUNDABLE_STATUSES:
            raise InvalidPaymentStateError(
                f"Cannot refund a payment in '{record.status.value}' state")
        try:
            amount_minor = to_minor_units(request.amount, record.currency)
        except ValueError as exc:
            raise PaymentValidationError(str(exc), code="invalid_amount") from exc
        if amount_minor <= 0:
            raise RefundNotAllowedError("Refund amount must be positive")
        if amount_minor > record.refundable_minor:
            raise RefundNotAllowedError(
                f"Refund exceeds refundable balance "
                f"({from_minor_units(record.refundable_minor, record.currency)} {record.currency})")

        gateway = await self._gateways.get(record.gateway)
        token = f"rf_{record.payment_id}_{len(record.refund_ids) + 1}"  # same attempt -> same token
        result = await gateway.refund_payment(replace(
            request, currency=record.currency, provider_payment_id=record.provider_payment_id,
            refund_token=token))
        if not result.accepted:
            raise PaymentGatewayError(result.error_message or "Refund rejected by gateway",
                                      code="refund_rejected")
        updated = await self._apply_refund(record, result.refund_id, from_minor_units(amount_minor, record.currency))
        return RefundOutcome(result.refund_id, from_minor_units(amount_minor, record.currency), updated)

    async def _apply_refund(self, record: PaymentRecord, refund_id: str, amount: Decimal) -> PaymentRecord:
        amount_minor = to_minor_units(amount, record.currency)
        updated = await self._repo.record_refund(record.payment_id, refund_id, amount_minor)
        if updated is None:  # same refund seen via API response *and* webhook
            return await self._repo.get(record.payment_id) or record
        full = updated.refunded_minor >= updated.amount_minor
        target = PaymentStatus.REFUNDED if full else PaymentStatus.PARTIALLY_REFUNDED
        if updated.status != target:
            moved = await self._repo.transition(
                record.payment_id, target,
                allowed_from={PaymentStatus.SUCCESS, PaymentStatus.PARTIALLY_REFUNDED})
            updated = moved or await self._repo.get(record.payment_id) or updated
        await self._publish(PaymentRefunded(
            payment_id=updated.payment_id, customer_id=updated.customer_id,
            plan_id=updated.plan_id, amount=amount, full=full))
        return updated

    # --------------------------------------------------------- core pipeline
    async def _apply_observation(
        self, record: PaymentRecord, status: Optional[PaymentStatus], *,
        amount: Optional[Decimal] = None, provider_payment_id: Optional[str] = None,
        raw_gateway_data: Optional[Dict[str, Any]] = None,
        failure_code: Optional[str] = None, failure_message: Optional[str] = None,
        source: str,
    ) -> PaymentRecord:
        if provider_payment_id and provider_payment_id != record.provider_payment_id:
            record = await self._repo.set_gateway_reference(
                record.payment_id, provider_payment_id=provider_payment_id, raw_gateway_data=raw_gateway_data) or record
        if status is None or status in REFUND_STATUSES or status == record.status:
            return record
        if not SM.can_transition(record.status, status):
            log.info("observation_ignored payment_id=%s from=%s to=%s source=%s",
                     record.payment_id, record.status.value, status.value, source)
            return record
        if (status == PaymentStatus.SUCCESS and amount is not None
                and not amounts_equal(amount, record.amount, record.currency)):
            log.critical("AMOUNT_MISMATCH payment_id=%s expected=%s observed=%s source=%s",
                         record.payment_id, record.amount, amount, source)
            raise PaymentAmountMismatchError(
                f"Gateway amount {amount} does not match expected {record.amount}")

        updated = await self._repo.transition(
            record.payment_id, status, allowed_from=SM.sources_for(status),
            provider_payment_id=provider_payment_id, raw_gateway_data=raw_gateway_data,
            failure_code=failure_code, failure_message=failure_message)
        if updated is None:  # another worker/webhook won the race
            return await self._repo.get(record.payment_id) or record
        log.info("payment_transition payment_id=%s %s->%s source=%s",
                 record.payment_id, record.status.value, status.value, source)
        print(f"🚀 [STATE TRANSITION] Payment ID: {record.payment_id} | {record.status.value} ➡️ {status.value} | Source: {source} | Method: {updated.payment_method}")
        await self._publish_transition(updated)
        return updated

    async def _publish_transition(self, record: PaymentRecord) -> None:
        if record.status == PaymentStatus.SUCCESS:
            await self._publish(self._succeeded_event(record))
        elif record.status in FAILURE_STATUSES:
            await self._publish(PaymentFailed(
                payment_id=record.payment_id, customer_id=record.customer_id,
                status=record.status, reason=record.failure_message))

    @staticmethod
    def _succeeded_event(record: PaymentRecord) -> PaymentSucceeded:
        return PaymentSucceeded(
            payment_id=record.payment_id, customer_id=record.customer_id,
            order_id=record.order_id, gateway=record.gateway, amount=record.amount,
            currency=record.currency, plan_id=record.plan_id)

    async def _publish(self, event) -> None:
        try:
            await self._events.publish(event)
        except Exception:  # noqa: BLE001
            log.exception("event_publish_failed event=%s", type(event).__name__)

    async def republish_entitlement_events(self, record: PaymentRecord) -> None:
        """Used by the reconciler when a subscriber failed earlier."""
        if record.status == PaymentStatus.SUCCESS:
            await self._publish(self._succeeded_event(record))
        elif record.status == PaymentStatus.REFUNDED:
            await self._publish(PaymentRefunded(
                payment_id=record.payment_id, customer_id=record.customer_id,
                plan_id=record.plan_id, amount=record.amount, full=True))

"""Safety net that makes the system self-healing. Run every few minutes from
your scheduler (cron / APScheduler / Celery beat) or POST /payments/admin/reconcile.

  1. Open payments that went quiet: ask the gateway; expire if abandoned.
  2. Succeeded/refunded payments whose entitlement side effect never completed:
     re-publish the event (handlers are idempotent).
"""
import logging
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Optional

from ..domain.clock import utcnow
from ..domain.entities import VerifyPaymentRequest
from ..domain.exceptions import PaymentError
from ..domain.ports import PaymentRepositoryPort
from .payment_service import PaymentService

log = logging.getLogger("payments.reconcile")


@dataclass
class ReconcileReport:
    checked: int = 0
    advanced: int = 0
    expired: int = 0
    errors: int = 0
    entitlements_replayed: int = 0


class ReconciliationService:
    def __init__(self, payments: PaymentService, repository: PaymentRepositoryPort):
        self._payments = payments
        self._repo = repository

    async def run(
        self, *, now: Optional[datetime] = None,
        stale_after: timedelta = timedelta(minutes=3),
        expire_after: timedelta = timedelta(hours=2),
        entitlement_window: timedelta = timedelta(hours=24),
        batch_size: int = 100,
    ) -> ReconcileReport:
        now = now or utcnow()
        report = ReconcileReport()

        for rec in await self._repo.find_stale_open(updated_before=now - stale_after, limit=batch_size):
            report.checked += 1
            try:
                current = rec
                if rec.status.value != "created":  # CREATED never reached the gateway
                    current = await self._payments.verify_payment(VerifyPaymentRequest(rec.payment_id))
                    if current.status != rec.status:
                        report.advanced += 1
                if current.status.is_open and rec.created_at and rec.created_at < now - expire_after:
                    await self._payments.expire_payment(rec.payment_id)
                    report.expired += 1
            except PaymentError as exc:
                report.errors += 1
                log.warning("reconcile_error payment_id=%s code=%s", rec.payment_id, exc.code)

        # 'updated_before' leaves in-flight handlers alone; the window protects
        # legacy rows (pre-dating entitlement tracking) from being re-granted.
        pending = await self._repo.find_entitlement_pending(
            updated_after=now - entitlement_window,
            updated_before=now - stale_after, limit=batch_size)
        for rec in pending:
            await self._payments.republish_entitlement_events(rec)
            report.entitlements_replayed += 1

        log.info("reconcile_done %s", report)
        return report

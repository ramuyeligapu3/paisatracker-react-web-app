"""Subscriber that turns payment events into plan entitlements.
Payments module stays plan-agnostic; this is the only place that bridges them."""
import logging

from ..domain.events import PaymentRefunded, PaymentSucceeded
from ..domain.ports import EntitlementPort, PaymentRepositoryPort

log = logging.getLogger("payments.entitlements")


class EntitlementSubscriber:
    def __init__(self, entitlements: EntitlementPort, repository: PaymentRepositoryPort):
        self._ent = entitlements
        self._repo = repository

    def register(self, bus) -> None:
        bus.subscribe(PaymentSucceeded, self.on_succeeded)
        bus.subscribe(PaymentRefunded, self.on_refunded)

    async def on_succeeded(self, event: PaymentSucceeded) -> None:
        if not event.plan_id:
            log.error("entitlement_skipped_no_plan payment_id=%s order_id=%s",
                      event.payment_id, event.order_id)
            return
        await self._ent.grant(event.customer_id, event.plan_id, event.payment_id)
        await self._repo.set_entitlement_state(event.payment_id, "applied")
        log.info("entitlement_granted payment_id=%s plan=%s", event.payment_id, event.plan_id)

    async def on_refunded(self, event: PaymentRefunded) -> None:
        if not event.full or not event.plan_id:
            return  # partial refunds keep access
        await self._ent.revoke(event.customer_id, event.plan_id, event.payment_id)
        await self._repo.set_entitlement_state(event.payment_id, "revoked")
        log.info("entitlement_revoked payment_id=%s plan=%s", event.payment_id, event.plan_id)

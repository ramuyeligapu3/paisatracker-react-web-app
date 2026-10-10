import asyncio
import unittest
from datetime import timedelta
from decimal import Decimal

from ..application.checkout_service import CheckoutService
from ..application.entitlement_handler import EntitlementSubscriber
from ..application.event_bus import InProcessEventBus
from ..application.payment_service import PaymentService
from ..application.reconciliation import ReconciliationService
from ..domain.entities import (
    CreatePaymentRequest, PaymentVerificationResult, RefundRequest, RefundResult,
    VerifyPaymentRequest, WebhookEnvelope, WebhookResult,
)
from ..domain.enums import PaymentStatus as S
from ..domain.exceptions import (
    DuplicateIdempotencyKeyError, InvalidPaymentStateError, PaymentAmountMismatchError,
    PaymentGatewayError, PaymentNotFoundError, PaymentValidationError, PaymentVerificationError,
    RefundNotAllowedError,
)
from .fakes import (
    FakeCustomers, FakeGateway, FakePlans, FakeResolver, InMemoryRepository, RecordingEntitlements,
)

ENV = WebhookEnvelope(b"{}", {}, "application/json")


class Base(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.repo = InMemoryRepository()
        self.gw = FakeGateway()
        self.ent = RecordingEntitlements()
        self.bus = InProcessEventBus()
        EntitlementSubscriber(self.ent, self.repo).register(self.bus)
        self.svc = PaymentService(FakeResolver(self.gw), self.repo, self.bus)
        self.checkout = CheckoutService(self.svc, FakePlans(), FakeCustomers())

    async def buy(self, plan="pro", key=None, customer="u1"):
        return (await self.checkout.buy_plan(
            customer_id=customer, plan_id=plan, gateway="fake", return_url="https://x/cb",
            idempotency_key=key)).creation

    def hook(self, payment_id, status=S.SUCCESS, amount="499.00", event="e", **kw):
        self.gw.webhook_result = WebhookResult(
            event_type=event, signature_valid=True, raw_payload={}, payment_id=payment_id,
            status=status, amount=None if amount is None else Decimal(amount),
            provider_event_id=kw.pop("event_id", event), **kw)


class CreateTests(Base):
    async def test_price_comes_from_catalog_and_plan_id_is_stored(self):
        c = await self.buy("pro")
        rec = self.repo.records[c.payment_id]
        self.assertEqual(rec.amount, Decimal("499.00"))
        self.assertEqual(rec.metadata["plan_id"], "pro")
        self.assertEqual(rec.status, S.REQUIRES_ACTION)
        self.assertEqual(rec.plan_id, "pro")   # not 'pro_ab12cd34'

    async def test_inactive_free_and_unknown_plans_rejected(self):
        for plan in ("old", "free", "nope"):
            with self.assertRaises(PaymentValidationError):
                await self.buy(plan)
        with self.assertRaises(PaymentValidationError):
            await self.buy("pro", customer="missing")
        self.assertEqual(self.gw.calls, [])   # nothing reached the gateway

    async def test_idempotent_replay_returns_same_payment_without_second_gateway_call(self):
        a = await self.buy("pro", key="key-12345678")
        b = await self.buy("pro", key="key-12345678")
        self.assertEqual(a.payment_id, b.payment_id)
        self.assertTrue(b.idempotent_replay)
        self.assertEqual(self.gw.calls.count("create"), 1)
        self.assertEqual(b.initiation.redirect_url, "https://pay.example/checkout")

    async def test_key_reuse_with_different_plan_is_a_conflict(self):
        await self.buy("pro", key="key-12345678")
        with self.assertRaises(DuplicateIdempotencyKeyError):
            await self.buy("pro_monthly", key="key-12345678")

    async def test_same_key_other_customer_is_independent(self):
        a = await self.buy("pro", key="key-12345678", customer="u1")
        b = await self.buy("pro", key="key-12345678", customer="u2")
        self.assertNotEqual(a.payment_id, b.payment_id)

    async def test_concurrent_identical_requests_create_one_payment(self):
        results = await asyncio.gather(*(self.buy("pro", key="key-12345678") for _ in range(5)))
        self.assertEqual(len({r.payment_id for r in results}), 1)
        self.assertEqual(len(self.repo.records), 1)

    async def test_gateway_failure_marks_payment_failed_not_zombie_created(self):
        self.gw.create_error = PaymentGatewayError("boom", code="gateway_error")
        with self.assertRaises(PaymentGatewayError):
            await self.buy("pro")
        (rec,) = self.repo.records.values()
        self.assertEqual(rec.status, S.FAILED)
        self.assertEqual(rec.failure_code, "gateway_error")

    async def test_unexpected_exception_is_wrapped(self):
        self.gw.create_error = RuntimeError("kaboom")
        with self.assertRaises(PaymentGatewayError):
            await self.buy("pro")
        self.assertEqual(next(iter(self.repo.records.values())).status, S.FAILED)

    async def test_bad_amount_precision_rejected(self):
        req = CreatePaymentRequest(order_id="o", amount=Decimal("1.005"), customer_id="u1",
                                   customer_name="n", customer_email="e@x.com", return_url="https://x", gateway="fake")
        with self.assertRaises(PaymentValidationError):
            await self.svc.create_payment(req)


class WebhookTests(Base):
    async def test_success_webhook_grants_plan_once_even_if_delivered_many_times_concurrently(self):
        c = await self.buy("pro")
        self.hook(c.payment_id)
        await asyncio.gather(*(self.svc.process_webhook("fake", ENV) for _ in range(8)))
        self.assertEqual(self.repo.records[c.payment_id].status, S.SUCCESS)
        self.assertEqual(self.ent.grants, [("u1", "pro", c.payment_id)])   # exactly once
        self.assertEqual(self.repo.records[c.payment_id].entitlement_state, "applied")

    async def test_duplicate_events_are_deduplicated_in_audit_log(self):
        c = await self.buy("pro")
        self.hook(c.payment_id, event_id="evt_1")
        for _ in range(3):
            await self.svc.process_webhook("fake", ENV)
        self.assertEqual(len(self.repo.events), 1)

    async def test_late_failure_cannot_override_success(self):
        c = await self.buy("pro")
        self.hook(c.payment_id, S.SUCCESS)
        await self.svc.process_webhook("fake", ENV)
        self.hook(c.payment_id, S.FAILED, amount=None, event_id="late")
        out = await self.svc.process_webhook("fake", ENV)
        self.assertEqual(out.status, S.SUCCESS)
        self.assertEqual(self.ent.revokes, [])

    async def test_failure_never_downgrades_a_paying_customer(self):
        c = await self.buy("pro")
        self.hook(c.payment_id, S.FAILED, amount=None)
        await self.svc.process_webhook("fake", ENV)
        self.assertEqual(self.ent.grants, [])
        self.assertEqual(self.ent.revokes, [])   # old code reverted the user to 'free' here

    async def test_amount_mismatch_is_rejected_and_nothing_granted(self):
        c = await self.buy("pro")
        self.hook(c.payment_id, amount="1.00")
        out = await self.svc.process_webhook("fake", ENV)
        self.assertEqual(out.event_status, "rejected_amount_mismatch")
        self.assertEqual(self.repo.records[c.payment_id].status, S.REQUIRES_ACTION)
        self.assertEqual(self.ent.grants, [])

    async def test_bad_signature_propagates_and_changes_nothing(self):
        c = await self.buy("pro")
        self.gw.webhook_error = PaymentVerificationError("bad sig")
        with self.assertRaises(PaymentVerificationError):
            await self.svc.process_webhook("fake", ENV)
        self.assertEqual(self.repo.records[c.payment_id].status, S.REQUIRES_ACTION)

    async def test_unknown_payment_is_acknowledged_not_errored(self):
        self.hook("pay_unknown")
        out = await self.svc.process_webhook("fake", ENV)
        self.assertEqual(out.event_status, "ignored_unmatched")

    async def test_fallback_lookup_by_provider_order_reference(self):
        c = await self.buy("pro")   # provider id 'prov_1'
        self.hook(None, provider_order_ref="prov_1")
        out = await self.svc.process_webhook("fake", ENV)
        self.assertEqual(out.status, S.SUCCESS)

    async def test_informational_event_does_not_transition(self):
        c = await self.buy("pro")
        self.hook(c.payment_id, status=None, amount=None, event="payment.failed")
        await self.svc.process_webhook("fake", ENV)
        self.assertEqual(self.repo.records[c.payment_id].status, S.REQUIRES_ACTION)

    async def test_provider_id_backfilled_from_webhook(self):
        c = await self.buy("pro")
        self.hook(c.payment_id, provider_payment_id="mihpay_77")
        await self.svc.process_webhook("fake", ENV)
        self.assertEqual(self.repo.records[c.payment_id].provider_payment_id, "mihpay_77")


class VerifyTests(Base):
    async def test_verify_uses_db_provider_id_and_applies_result(self):
        c = await self.buy("pro")
        self.gw.verify_result = PaymentVerificationResult(c.payment_id, S.SUCCESS, amount=Decimal("499.00"))
        rec = await self.svc.verify_payment(VerifyPaymentRequest(c.payment_id, provider_payment_id="attacker"))
        self.assertEqual(rec.status, S.SUCCESS)
        self.assertEqual(self.ent.grants, [("u1", "pro", c.payment_id)])

    async def test_settled_payments_skip_the_gateway(self):
        c = await self.buy("pro")
        self.gw.verify_result = PaymentVerificationResult(c.payment_id, S.SUCCESS, amount=Decimal("499"))
        await self.svc.verify_payment(VerifyPaymentRequest(c.payment_id))
        await self.svc.verify_payment(VerifyPaymentRequest(c.payment_id))
        self.assertEqual(self.gw.calls.count("verify"), 1)

    async def test_verify_amount_mismatch_raises(self):
        c = await self.buy("pro")
        self.gw.verify_result = PaymentVerificationResult(c.payment_id, S.SUCCESS, amount=Decimal("1"))
        with self.assertRaises(PaymentAmountMismatchError):
            await self.svc.verify_payment(VerifyPaymentRequest(c.payment_id))

    async def test_ownership_is_enforced_with_404(self):
        c = await self.buy("pro", customer="u1")
        with self.assertRaises(PaymentNotFoundError):
            await self.svc.get_payment(c.payment_id, customer_id="u2")
        self.assertEqual((await self.svc.get_payment(c.payment_id, customer_id="u1")).payment_id, c.payment_id)

    async def test_status_polling_is_throttled(self):
        c = await self.buy("pro")
        self.gw.verify_result = PaymentVerificationResult(c.payment_id, S.PENDING)
        for _ in range(5):
            await self.svc.refresh_status(c.payment_id, customer_id="u1")
        self.assertEqual(self.gw.calls.count("verify"), 1)


class RefundTests(Base):
    async def paid(self):
        c = await self.buy("pro")
        self.hook(c.payment_id)
        await self.svc.process_webhook("fake", ENV)
        return c

    def refund_ok(self, rid, amount):
        self.gw.refund_result = RefundResult(rid, True, Decimal(amount))

    async def test_partial_refund_keeps_access_full_refund_revokes(self):
        c = await self.paid()
        self.refund_ok("r1", "100.00")
        out = await self.svc.refund_payment(RefundRequest(c.payment_id, Decimal("100.00")))
        self.assertEqual(out.record.status, S.PARTIALLY_REFUNDED)
        self.assertEqual(self.ent.revokes, [])
        self.refund_ok("r2", "399.00")
        out = await self.svc.refund_payment(RefundRequest(c.payment_id, Decimal("399.00")))
        self.assertEqual(out.record.status, S.REFUNDED)
        self.assertEqual(self.ent.revokes, [("u1", "pro", c.payment_id)])

    async def test_cannot_refund_more_than_remaining(self):
        c = await self.paid()
        self.refund_ok("r1", "400.00")
        await self.svc.refund_payment(RefundRequest(c.payment_id, Decimal("400.00")))
        with self.assertRaises(RefundNotAllowedError):
            await self.svc.refund_payment(RefundRequest(c.payment_id, Decimal("100.00")))

    async def test_refund_tokens_are_unique_per_attempt(self):
        c = await self.paid()
        self.refund_ok("r1", "10.00")
        await self.svc.refund_payment(RefundRequest(c.payment_id, Decimal("10.00")))
        self.refund_ok("r2", "10.00")
        await self.svc.refund_payment(RefundRequest(c.payment_id, Decimal("10.00")))
        tokens = [r.refund_token for r in self.gw.refund_requests]
        self.assertEqual(len(set(tokens)), 2)

    async def test_unpaid_payment_cannot_be_refunded(self):
        c = await self.buy("pro")
        with self.assertRaises(InvalidPaymentStateError):
            await self.svc.refund_payment(RefundRequest(c.payment_id, Decimal("1")))

    async def test_gateway_rejection_does_not_change_state(self):
        c = await self.paid()
        self.gw.refund_result = RefundResult("r", False, Decimal("5"), error_message="nope")
        with self.assertRaises(PaymentGatewayError):
            await self.svc.refund_payment(RefundRequest(c.payment_id, Decimal("5")))
        self.assertEqual(self.repo.records[c.payment_id].status, S.SUCCESS)

    async def test_refund_seen_via_api_and_webhook_is_counted_once(self):
        c = await self.paid()
        self.refund_ok("rfnd_1", "100.00")
        await self.svc.refund_payment(RefundRequest(c.payment_id, Decimal("100.00")))
        self.gw.webhook_result = WebhookResult(
            event_type="refund.processed", signature_valid=True, raw_payload={}, payment_id=c.payment_id,
            refund_id="rfnd_1", refund_amount=Decimal("100.00"), provider_event_id="e9")
        await self.svc.process_webhook("fake", ENV)
        self.assertEqual(self.repo.records[c.payment_id].refunded_minor, 10000)

    async def test_refund_made_in_gateway_dashboard_is_picked_up_by_webhook(self):
        c = await self.paid()
        self.gw.webhook_result = WebhookResult(
            event_type="refund.processed", signature_valid=True, raw_payload={}, payment_id=c.payment_id,
            refund_id="dash_1", refund_amount=Decimal("499.00"), provider_event_id="e10")
        await self.svc.process_webhook("fake", ENV)
        self.assertEqual(self.repo.records[c.payment_id].status, S.REFUNDED)
        self.assertEqual(len(self.ent.revokes), 1)


class ReconcileTests(Base):
    def setUp(self):
        super().setUp()
        self.rec = ReconciliationService(self.svc, self.repo)

    async def test_stale_pending_payment_is_advanced_from_gateway_truth(self):
        c = await self.buy("pro")
        self.repo.age(c.payment_id, timedelta(minutes=10))
        self.gw.verify_result = PaymentVerificationResult(c.payment_id, S.SUCCESS, amount=Decimal("499"))
        report = await self.rec.run()
        self.assertEqual((report.checked, report.advanced), (1, 1))
        self.assertEqual(self.repo.records[c.payment_id].status, S.SUCCESS)

    async def test_abandoned_payment_expires(self):
        c = await self.buy("pro")
        self.repo.age(c.payment_id, timedelta(hours=3))
        self.gw.verify_result = PaymentVerificationResult(c.payment_id, S.PENDING)
        report = await self.rec.run()
        self.assertEqual(report.expired, 1)
        self.assertEqual(self.repo.records[c.payment_id].status, S.EXPIRED)

    async def test_failed_entitlement_is_retried_by_reconciler(self):
        c = await self.buy("pro")
        self.ent.fail_next_grant = True
        self.hook(c.payment_id)
        await self.svc.process_webhook("fake", ENV)          # subscriber fails, payment still SUCCESS
        self.assertEqual(self.repo.records[c.payment_id].status, S.SUCCESS)
        self.assertEqual(self.ent.grants, [])
        self.repo.age(c.payment_id, timedelta(minutes=10))
        report = await self.rec.run()
        self.assertEqual(report.entitlements_replayed, 1)
        self.assertEqual(self.ent.grants, [("u1", "pro", c.payment_id)])
        self.assertEqual((await self.rec.run()).entitlements_replayed, 0)   # converged

    async def test_legacy_old_payments_are_never_regranted(self):
        c = await self.buy("pro")
        self.hook(c.payment_id)
        await self.svc.process_webhook("fake", ENV)
        self.repo.age(c.payment_id, timedelta(days=90))
        self.repo.records[c.payment_id] = __import__("dataclasses").replace(
            self.repo.records[c.payment_id], entitlement_state=None)
        self.ent.grants.clear()
        report = await self.rec.run()
        self.assertEqual(report.entitlements_replayed, 0)
        self.assertEqual(self.ent.grants, [])


if __name__ == "__main__":
    unittest.main()

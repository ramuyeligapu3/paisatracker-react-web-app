import unittest
from decimal import Decimal

from ..domain.entities import WebhookEnvelope, resolve_plan_code
from ..domain.enums import PaymentStatus as S
from ..domain.exceptions import InvalidPaymentStateError
from ..domain.money import amounts_equal, format_amount, from_minor_units, to_minor_units
from ..domain.plans import plan_id_from_order_id
from ..domain.state_machine import PaymentStateMachine as SM


class MoneyTests(unittest.TestCase):
    def test_float_artifacts_do_not_leak(self):
        self.assertEqual(int(19.99 * 100), 1998)             # the bug float causes
        self.assertEqual(to_minor_units(Decimal("19.99")), 1999)
        self.assertEqual(to_minor_units(19.99), 1999)        # floats are routed through str()
        self.assertEqual(to_minor_units("0.30"), 30)

    def test_rejects_sub_paisa_precision(self):
        with self.assertRaises(ValueError):
            to_minor_units(Decimal("1.005"))

    def test_currencies_and_formats(self):
        self.assertEqual(to_minor_units(500, "JPY"), 500)
        self.assertEqual(to_minor_units("1.234", "KWD"), 1234)
        self.assertEqual(from_minor_units(49900), Decimal("499.00"))
        self.assertEqual(format_amount(499), "499.00")
        self.assertTrue(amounts_equal("499", Decimal("499.00")))
        self.assertFalse(amounts_equal("499.00", "499.01"))


class PlanParsingTests(unittest.TestCase):
    def test_regression_old_code_returned_pro_ab12cd34(self):
        self.assertEqual(plan_id_from_order_id("plan_pro_ab12cd34"), "pro")
        self.assertEqual(plan_id_from_order_id("plan_premium_ab12cd34"), "premium")

    def test_multi_segment_plan_ids(self):
        self.assertEqual(plan_id_from_order_id("plan_pro_monthly_ab12cd34"), "pro_monthly")

    def test_unknown_formats_never_guess(self):
        for bad in (None, "", "Order_pro_x", "plan_pro", "random"):
            self.assertIsNone(plan_id_from_order_id(bad))
        self.assertEqual(resolve_plan_code("plan_pro_ab12cd34"), "pro")


class StateMachineTests(unittest.TestCase):
    def test_terminal_states(self):
        for s in (S.FAILED, S.CANCELLED, S.EXPIRED, S.REFUNDED):
            for t in S:
                if t != s:
                    self.assertFalse(SM.can_transition(s, t), (s, t))

    def test_refund_paths(self):
        self.assertTrue(SM.can_transition(S.SUCCESS, S.PARTIALLY_REFUNDED))
        self.assertTrue(SM.can_transition(S.PARTIALLY_REFUNDED, S.REFUNDED))
        self.assertFalse(SM.can_transition(S.PENDING, S.REFUNDED))
        with self.assertRaises(InvalidPaymentStateError):
            SM.validate_transition(S.FAILED, S.SUCCESS)

    def test_sources_for_is_the_cas_guard(self):
        self.assertEqual(SM.sources_for(S.SUCCESS), {S.CREATED, S.REQUIRES_ACTION, S.PENDING})
        self.assertNotIn(S.SUCCESS, SM.sources_for(S.SUCCESS))


class EnvelopeTests(unittest.TestCase):
    def test_json_form_and_query(self):
        self.assertEqual(WebhookEnvelope(b'{"a":1}', {}, "application/json").payload(), {"a": 1})
        self.assertEqual(WebhookEnvelope(b"a=1&b=2", {}, "application/x-www-form-urlencoded").payload(),
                         {"a": "1", "b": "2"})
        self.assertEqual(WebhookEnvelope(b"", {}, "", {"status": "x"}).payload(), {"status": "x"})
        self.assertEqual(WebhookEnvelope(b"[1,2]", {}, "application/json").payload(), {})


if __name__ == "__main__":
    unittest.main()

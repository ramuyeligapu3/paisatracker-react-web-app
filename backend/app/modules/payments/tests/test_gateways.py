import hashlib
import hmac
import json
import unittest
from decimal import Decimal

from ..domain.entities import (
    CreatePaymentRequest, RefundRequest, VerifyPaymentRequest, WebhookEnvelope,
)
from ..domain.enums import PaymentStatus as S
from ..domain.exceptions import (
    GatewayUnavailableError, PaymentGatewayError, PaymentTimeoutError, PaymentVerificationError,
)
from ..infrastructure.http import (
    GatewayHttpClient, HttpResponse, TransportError, TransportTimeout,
)
from ..infrastructure.payu.gateway import PayUGateway
from ..infrastructure.provider import GatewayConfig, GatewayProvider
from ..infrastructure.razorpay.gateway import RazorpayGateway
from ..infrastructure.registry import build_default_registry
from ..infrastructure.redaction import redact
from .fakes import FakeTransport, json_response

KEY, SALT = "mkey", "msalt"


def sha512(*fields):  # independent re-statement of PayU's documented sequences
    return hashlib.sha512("|".join(fields).encode()).hexdigest()


def payu_gateway(transport):
    return PayUGateway.from_config(
        GatewayConfig("payu", "sandbox", {"key": KEY, "salt": SALT}), transport)


def create_req(**kw):
    base = dict(order_id="plan_pro_ab12cd34", amount=Decimal("499.00"), customer_id="u1",
                customer_name="Asha | Rao", customer_email="a@x.com", return_url="https://api/cb",
                payment_id="pay_1", gateway="payu")
    base.update(kw)
    return CreatePaymentRequest(**base)


class PayUTests(unittest.IsolatedAsyncioTestCase):
    async def test_payment_hash_matches_documented_sequence_and_pipe_is_sanitised(self):
        gw = payu_gateway(FakeTransport())
        res = await gw.create_payment(create_req())
        f = res.payload_form
        self.assertEqual(f["firstname"], "Asha   Rao")           # '|' would corrupt the hash
        expected = sha512(KEY, "pay_1", "499.00", f["productinfo"], f["firstname"], "a@x.com",
                          "", "", "", "", "", "", "", "", "", "", SALT)
        self.assertEqual(f["hash"], expected)
        self.assertEqual(res.status, S.REQUIRES_ACTION)
        self.assertEqual(res.redirect_url, "https://test.payu.in/_payment")

    async def test_amount_is_formatted_from_decimal(self):
        res = await payu_gateway(FakeTransport()).create_payment(create_req(amount=Decimal("19.9")))
        self.assertEqual(res.payload_form["amount"], "19.90")

    def signed(self, **over):
        p = dict(key=KEY, txnid="pay_1", amount="499.00", productinfo="Order_x", firstname="Asha",
                 email="a@x.com", status="success", mihpayid="403993715", udf1="", udf2="", udf3="",
                 udf4="", udf5="")
        p.update(over)
        p["hash"] = sha512(SALT, p["status"], "", "", "", "", "", p["udf5"], p["udf4"], p["udf3"],
                           p["udf2"], p["udf1"], p["email"], p["firstname"], p["productinfo"],
                           p["amount"], p["txnid"], KEY)
        return p

    def env(self, payload):
        from urllib.parse import urlencode
        return WebhookEnvelope(urlencode(payload).encode(), {}, "application/x-www-form-urlencoded")

    async def test_valid_callback_is_accepted_and_normalised(self):
        r = await payu_gateway(FakeTransport()).parse_webhook(self.env(self.signed()))
        self.assertEqual((r.payment_id, r.status, r.amount, r.provider_payment_id),
                         ("pay_1", S.SUCCESS, Decimal("499.00"), "403993715"))

    async def test_tampered_amount_or_status_is_rejected(self):
        gw = payu_gateway(FakeTransport())
        good = self.signed(status="failure")
        for tampered in (dict(good, status="success"), dict(good, amount="1.00"), dict(good, hash="")):
            with self.assertRaises(PaymentVerificationError):
                await gw.parse_webhook(self.env(tampered))

    async def test_wrong_merchant_key_rejected(self):
        with self.assertRaises(PaymentVerificationError):
            await payu_gateway(FakeTransport()).parse_webhook(self.env(self.signed(key="other")))

    async def test_status_mapping_regressions(self):
        from ..infrastructure.payu.mapper import PayUMapper as M
        self.assertEqual(M.map_status("expired"), S.EXPIRED)
        self.assertEqual(M.map_status("x"), S.PENDING)            # old code: 'x' in ("expired") was True
        self.assertEqual(M.map_status("userCancelled"), S.CANCELLED)
        self.assertEqual(M.map_status("failure"), S.FAILED)
        self.assertEqual(M.map_status("in progress"), S.PENDING)

    async def test_verify_maps_transaction_details(self):
        t = FakeTransport([json_response({"status": 1, "transaction_details": {"pay_1": {
            "mihpayid": "403", "status": "success", "unmappedstatus": "captured",
            "transaction_amount": "499.00"}}})])
        res = await payu_gateway(t).verify_payment(VerifyPaymentRequest("pay_1"))
        self.assertEqual((res.status, res.amount, res.provider_payment_id), (S.SUCCESS, Decimal("499.00"), "403"))
        sent = t.requests[0]["data"]
        self.assertEqual(sent["hash"], sha512(KEY, "verify_payment", "pay_1", SALT))
        self.assertIn("form=2", t.requests[0]["url"])

    async def test_verify_not_found_stays_pending_never_failed(self):
        t = FakeTransport([json_response({"status": 0, "transaction_details": {"pay_1": {
            "mihpayid": "Not Found", "status": "Not Found"}}})])
        res = await payu_gateway(t).verify_payment(VerifyPaymentRequest("pay_1"))
        self.assertEqual(res.status, S.PENDING)
        self.assertIsNone(res.provider_payment_id)

    async def test_refund_uses_mihpayid_unique_token_and_amount(self):
        t = FakeTransport([json_response({"status": 1, "msg": "queued", "request_id": "rq1"})])
        res = await payu_gateway(t).refund_payment(RefundRequest(
            "pay_1", Decimal("100"), provider_payment_id="403", refund_token="rf_pay_1_1"))
        d = t.requests[0]["data"]
        self.assertEqual((d["var1"], d["var2"], d["var3"], d["command"]),
                         ("403", "rf_pay_1_1", "100.00", "cancel_refund_transaction"))
        self.assertEqual(d["hash"], sha512(KEY, "cancel_refund_transaction", "403", SALT))
        self.assertTrue(res.accepted)

    async def test_refund_without_mihpayid_fails_fast(self):
        with self.assertRaises(PaymentGatewayError):
            await payu_gateway(FakeTransport()).refund_payment(
                RefundRequest("pay_1", Decimal("1"), provider_payment_id="pay_1"))

    async def test_s2s_intent_failure_degrades_to_hosted_checkout(self):
        t = FakeTransport([TransportError("down")] )
        gw = payu_gateway(t)
        res = await gw.create_payment(create_req(upi_app="gpay"))
        self.assertIsNone(res.deeplink)
        self.assertEqual(res.status, S.REQUIRES_ACTION)
        self.assertEqual(len(t.requests), 1)      # S2S start is never retried

    async def test_s2s_intent_extracts_deeplink(self):
        t = FakeTransport([json_response({"result": {"intentURIData": "upi://pay?pa=x@y&am=499"}})])
        res = await payu_gateway(t).create_payment(create_req(upi_app="gpay"))
        self.assertEqual(res.deeplink, "upi://pay?pa=x@y&am=499")

    async def test_missing_credentials_is_a_config_error(self):
        with self.assertRaises(PaymentGatewayError):
            PayUGateway.from_config(GatewayConfig("payu", "sandbox", {}), FakeTransport())


WH_SECRET = "whsec"


def rzp(transport, webhook_secret=WH_SECRET):
    return RazorpayGateway.from_config(GatewayConfig("razorpay", "sandbox", {
        "api_key": "rzp_test_1", "secret_key": "sek", "webhook_secret": webhook_secret}), transport)


def signed_hook(payload, secret=WH_SECRET, event_id="evt_1"):
    body = json.dumps(payload).encode()
    sig = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return WebhookEnvelope(body, {"x-razorpay-signature": sig, "x-razorpay-event-id": event_id}, "application/json")


def captured(amount=49900, status="captured"):
    return {"event": "payment.captured", "payload": {"payment": {"entity": {
        "id": "pay_X", "order_id": "order_1", "amount": amount, "currency": "INR", "status": status,
        "notes": {"payment_id": "pay_1"}}}}}


class RazorpayTests(unittest.IsolatedAsyncioTestCase):
    async def test_create_order_sends_minor_units_and_returns_checkout_data(self):
        t = FakeTransport([json_response({"id": "order_1"})])
        res = await rzp(t).create_payment(create_req(gateway="razorpay", amount=Decimal("19.99")))
        self.assertEqual(t.requests[0]["json"]["amount"], 1999)          # not 1998
        self.assertEqual(t.requests[0]["auth"], ("rzp_test_1", "sek"))
        self.assertEqual(res.provider_payment_id, "order_1")
        self.assertEqual(res.raw_reference["rzp_order_id"], "order_1")
        self.assertIsNone(res.deeplink)                                  # no fake merchant@razorpay UPI link

    async def test_create_order_api_error_is_raised_not_simulated(self):
        t = FakeTransport([json_response({"error": {"code": "BAD_REQUEST_ERROR", "description": "bad"}}, 400)])
        with self.assertRaises(PaymentGatewayError) as cm:
            await rzp(t).create_payment(create_req(gateway="razorpay"))
        self.assertEqual(cm.exception.code, "BAD_REQUEST_ERROR")

    async def test_create_is_not_retried_on_timeout(self):
        t = FakeTransport([TransportTimeout("slow")])
        with self.assertRaises(PaymentTimeoutError):
            await rzp(t).create_payment(create_req(gateway="razorpay"))
        self.assertEqual(len(t.requests), 1)

    async def test_webhook_signature_valid(self):
        r = await rzp(FakeTransport()).parse_webhook(signed_hook(captured()))
        self.assertEqual((r.payment_id, r.status, r.amount, r.provider_event_id, r.provider_order_ref),
                         ("pay_1", S.SUCCESS, Decimal("499.00"), "evt_1", "order_1"))

    async def test_webhook_signature_invalid_or_missing_or_wrong_secret(self):
        gw = rzp(FakeTransport())
        env = signed_hook(captured())
        with self.assertRaises(PaymentVerificationError):
            await gw.parse_webhook(WebhookEnvelope(env.body + b" ", env.headers, "application/json"))
        with self.assertRaises(PaymentVerificationError):
            await gw.parse_webhook(WebhookEnvelope(env.body, {}, "application/json"))
        with self.assertRaises(PaymentVerificationError):
            await gw.parse_webhook(signed_hook(captured(), secret="attacker"))

    async def test_webhooks_fail_closed_when_secret_not_configured(self):
        with self.assertRaises(PaymentGatewayError) as cm:
            await rzp(FakeTransport(), webhook_secret="").parse_webhook(signed_hook(captured()))
        self.assertTrue(cm.exception.retryable)

    async def test_payment_failed_attempt_does_not_fail_the_order(self):
        p = {"event": "payment.failed", "payload": {"payment": {"entity": {
            "id": "pay_X", "order_id": "order_1", "notes": {"payment_id": "pay_1"},
            "error_code": "BAD_REQUEST_ERROR", "error_description": "declined"}}}}
        r = await rzp(FakeTransport()).parse_webhook(signed_hook(p))
        self.assertIsNone(r.status)
        self.assertEqual(r.error_message, "declined")

    async def test_order_paid_event_and_receipt_fallback(self):
        p = {"event": "order.paid", "payload": {"order": {"entity": {
            "id": "order_1", "amount_paid": 49900, "currency": "INR", "receipt": "rcpt_pay_1"}}}}
        r = await rzp(FakeTransport()).parse_webhook(signed_hook(p))
        self.assertEqual((r.payment_id, r.status, r.amount), ("pay_1", S.SUCCESS, Decimal("499.00")))

    async def test_refund_event_is_normalised(self):
        p = {"event": "refund.processed", "payload": {
            "refund": {"entity": {"id": "rfnd_1", "amount": 10000, "currency": "INR"}},
            "payment": {"entity": {"id": "pay_X", "order_id": "order_1", "notes": {"payment_id": "pay_1"}}}}}
        r = await rzp(FakeTransport()).parse_webhook(signed_hook(p))
        self.assertEqual((r.refund_id, r.refund_amount, r.status), ("rfnd_1", Decimal("100.00"), None))

    def vreq(self, raw=None):
        return VerifyPaymentRequest("pay_1", provider_payment_id="order_1", raw_data=raw)

    async def test_verify_maps_order_status_and_never_infers_failure(self):
        for rz, expected in (("paid", S.SUCCESS), ("attempted", S.PENDING), ("created", S.REQUIRES_ACTION)):
            t = FakeTransport([json_response({"id": "order_1", "status": rz, "amount": 49900,
                                              "amount_paid": 49900 if rz == "paid" else 0, "currency": "INR"})])
            res = await rzp(t).verify_payment(self.vreq())
            self.assertEqual(res.status, expected, rz)
        self.assertEqual(res.amount, Decimal("499.00"))

    async def test_verify_checks_checkout_signature_and_order_binding(self):
        good = hmac.new(b"sek", b"order_1|pay_X", hashlib.sha256).hexdigest()
        t = FakeTransport([json_response({"status": "paid", "amount_paid": 49900, "currency": "INR"})])
        res = await rzp(t).verify_payment(self.vreq({
            "razorpay_order_id": "order_1", "razorpay_payment_id": "pay_X", "razorpay_signature": good}))
        self.assertEqual(res.status, S.SUCCESS)
        for bad in ({"razorpay_order_id": "order_1", "razorpay_payment_id": "pay_X", "razorpay_signature": "0" * 64},
                    {"razorpay_order_id": "order_OTHER", "razorpay_payment_id": "pay_X", "razorpay_signature": good},
                    {"razorpay_payment_id": "pay_X"}):
            with self.assertRaises(PaymentVerificationError):
                await rzp(FakeTransport()).verify_payment(self.vreq(bad))

    async def test_verify_retries_transient_failure_then_succeeds(self):
        t = FakeTransport([json_response({}, 503), json_response({"status": "paid", "amount_paid": 49900, "currency": "INR"})])
        gw = rzp(t)
        gw._client._http._sleep = lambda s: __import__("asyncio").sleep(0)
        self.assertEqual((await gw.verify_payment(self.vreq())).status, S.SUCCESS)
        self.assertEqual(len(t.requests), 2)

    async def test_refund_targets_captured_payment_with_minor_units(self):
        t = FakeTransport([
            json_response({"items": [{"id": "pay_A", "status": "failed"}, {"id": "pay_B", "status": "captured"}]}),
            json_response({"id": "rfnd_9", "status": "processed"})])
        res = await rzp(t).refund_payment(RefundRequest(
            "pay_1", Decimal("100.50"), provider_payment_id="order_1", reason="dup", refund_token="rf_pay_1_1"))
        self.assertTrue(t.requests[1]["url"].endswith("/payments/pay_B/refund"))
        self.assertEqual(t.requests[1]["json"], {"amount": 10050, "receipt": "rf_pay_1_1", "notes": {"reason": "dup"}})
        self.assertEqual((res.refund_id, res.accepted), ("rfnd_9", True))

    async def test_refund_without_captured_payment_errors(self):
        t = FakeTransport([json_response({"items": [{"id": "pay_A", "status": "authorized"}]})])
        with self.assertRaises(PaymentGatewayError):
            await rzp(t).refund_payment(RefundRequest("pay_1", Decimal("1"), provider_payment_id="order_1"))


class HttpClientTests(unittest.IsolatedAsyncioTestCase):
    async def noop(self, s):
        pass

    def client(self, t, **kw):
        return GatewayHttpClient(t, gateway="g", sleep=self.noop, **kw)

    async def test_idempotent_calls_retry_on_5xx_and_timeouts_up_to_limit(self):
        t = FakeTransport([TransportTimeout("x"), HttpResponse(502), HttpResponse(200, b"{}")])
        r = await self.client(t).request("GET", "https://x", operation="op", idempotent=True)
        self.assertEqual((r.status_code, len(t.requests)), (200, 3))

    async def test_gives_up_after_budget_with_typed_error(self):
        t = FakeTransport([TransportError("x")] * 3)
        with self.assertRaises(PaymentGatewayError) as cm:
            await self.client(t).request("GET", "https://x", operation="op", idempotent=True)
        self.assertTrue(cm.exception.retryable)
        self.assertEqual(len(t.requests), 3)

    async def test_non_idempotent_calls_are_never_retried(self):
        t = FakeTransport([HttpResponse(503), HttpResponse(200)])
        r = await self.client(t).request("POST", "https://x", operation="op", idempotent=False)
        self.assertEqual((r.status_code, len(t.requests)), (503, 1))

    async def test_4xx_is_not_retried(self):
        t = FakeTransport([HttpResponse(400), HttpResponse(200)])
        r = await self.client(t).request("GET", "https://x", operation="op", idempotent=True)
        self.assertEqual((r.status_code, len(t.requests)), (400, 1))


class ProviderTests(unittest.IsolatedAsyncioTestCase):
    class Source:
        def __init__(self, cfg):
            self.cfg, self.calls = cfg, 0

        async def get_enabled(self, provider):
            self.calls += 1
            return self.cfg

    async def test_cache_reuse_ttl_refresh_and_credential_rotation(self):
        now = [0.0]
        src = self.Source(GatewayConfig("payu", "sandbox", {"key": "k", "salt": "s"}))
        prov = GatewayProvider(src, build_default_registry(), FakeTransport(), ttl_seconds=60, clock=lambda: now[0])
        g1 = await prov.get("PayU ")
        self.assertIs(await prov.get("payu"), g1)
        self.assertEqual(src.calls, 1)
        now[0] = 61                                  # TTL expired, same creds -> same instance, no rebuild
        self.assertIs(await prov.get("payu"), g1)
        self.assertEqual(src.calls, 2)
        src.cfg = GatewayConfig("payu", "sandbox", {"key": "k2", "salt": "s2"})
        now[0] = 200                                 # creds rotated by an admin -> new instance
        self.assertIsNot(await prov.get("payu"), g1)

    async def test_disabled_and_unsupported_gateways(self):
        prov = GatewayProvider(self.Source(None), build_default_registry(), FakeTransport())
        with self.assertRaises(GatewayUnavailableError):
            await prov.get("payu")
        from ..domain.exceptions import PaymentValidationError
        with self.assertRaises(PaymentValidationError):
            await prov.get("stripe")

    def test_redaction(self):
        out = redact({"salt": "s", "hash": "h", "email": "asha@example.com", "phone": "9876543210",
                      "amount": "1", "nested": [{"api_key": "k", "status": "ok"}]})
        self.assertEqual(out["salt"], "***")
        self.assertEqual(out["email"], "a***@example.com")
        self.assertEqual(out["phone"], "******3210")
        self.assertEqual(out["nested"][0], {"api_key": "***", "status": "ok"})
        self.assertEqual(out["amount"], "1")


if __name__ == "__main__":
    unittest.main()

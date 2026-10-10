import pytest
from decimal import Decimal
from backend.app.modules.payments.domain.enums import PaymentStatus, PaymentMethod
from backend.app.modules.payments.domain.entities import (
    CreatePaymentRequest,
    VerifyPaymentRequest,
    RefundRequest
)
from backend.app.modules.payments.domain.exceptions import InvalidPaymentStateError
from backend.app.modules.payments.domain.state_machine import PaymentStateMachine
from backend.app.modules.payments.infrastructure.payu.hash import PayUHashService
from backend.app.modules.payments.infrastructure.payu.gateway import PayUGateway
from backend.app.modules.payments.infrastructure.razorpay.gateway import RazorpayGateway
from backend.app.modules.payments.infrastructure.registry import PaymentGatewayRegistry

# --- 1. PayU Hashing Unit Tests ---
def test_payu_hash_generation():
    service = PayUHashService(key="test_key", salt="test_salt")
    hash_val = service.generate_payment_hash(
        txnid="tx_123",
        amount="100.00",
        productinfo="Order_1",
        firstname="John",
        email="john@example.com"
    )
    assert isinstance(hash_val, str)
    assert len(hash_val) == 128  # SHA-512 hex string length

def test_payu_reverse_hash_verification():
    service = PayUHashService(key="test_key", salt="test_salt")
    # Generate expected hash using reverse pattern: SALT|status||||||udf5|udf4|udf3|udf2|udf1|email|firstname|productinfo|amount|txnid|key
    import hashlib
    raw_str = "test_salt|success||||||||||john@example.com|John|Order_1|100.00|tx_123|test_key"
    expected_hash = hashlib.sha512(raw_str.encode("utf-8")).hexdigest()

    is_valid = service.verify_response_hash(
        received_hash=expected_hash,
        status="success",
        txnid="tx_123",
        amount="100.00",
        productinfo="Order_1",
        firstname="John",
        email="john@example.com"
    )
    assert is_valid is True

def test_payu_tampered_hash():
    service = PayUHashService(key="test_key", salt="test_salt")
    is_valid = service.verify_response_hash(
        received_hash="tampered_invalid_hash",
        status="success",
        txnid="tx_123",
        amount="100.00",
        productinfo="Order_1",
        firstname="John",
        email="john@example.com"
    )
    assert is_valid is False

# --- 2. State Machine Unit Tests ---
def test_valid_state_transitions():
    assert PaymentStateMachine.can_transition(PaymentStatus.CREATED, PaymentStatus.PENDING) is True
    assert PaymentStateMachine.can_transition(PaymentStatus.CREATED, PaymentStatus.REQUIRES_ACTION) is True
    assert PaymentStateMachine.can_transition(PaymentStatus.PENDING, PaymentStatus.SUCCESS) is True
    assert PaymentStateMachine.can_transition(PaymentStatus.SUCCESS, PaymentStatus.REFUNDED) is True

def test_invalid_state_transitions():
    assert PaymentStateMachine.can_transition(PaymentStatus.SUCCESS, PaymentStatus.PENDING) is False
    assert PaymentStateMachine.can_transition(PaymentStatus.FAILED, PaymentStatus.SUCCESS) is False
    assert PaymentStateMachine.can_transition(PaymentStatus.REFUNDED, PaymentStatus.SUCCESS) is False

    with pytest.raises(InvalidPaymentStateError):
        PaymentStateMachine.validate_transition(PaymentStatus.SUCCESS, PaymentStatus.FAILED)

# --- 3. Gateway Registry & Contract Tests ---
@pytest.mark.asyncio
async def test_gateway_contract_compliance():
    registry = PaymentGatewayRegistry()
    payu = PayUGateway(key="key", salt="salt")
    rzp = RazorpayGateway(key_id="rzp_123", key_secret="secret")

    registry.register("payu", payu)
    registry.register("razorpay", rzp)

    req = CreatePaymentRequest(
        payment_id="pay_test_1",
        order_id="ord_100",
        amount=Decimal("250.00"),
        currency="INR",
        customer_id="cust_1",
        customer_name="Alice",
        customer_email="alice@example.com",
        customer_phone="9999999999",
        payment_method=PaymentMethod.UPI,
        gateway="payu",
        return_url="http://localhost/return"
    )

    # Test PayU initiation
    payu_res = await payu.create_payment(req)
    assert payu_res.status in (PaymentStatus.REQUIRES_ACTION, PaymentStatus.PENDING)
    assert payu_res.redirect_url is not None

    # Test Razorpay initiation with same domain entity
    req.gateway = "razorpay"
    rzp_res = await rzp.create_payment(req)
    assert rzp_res.status == PaymentStatus.REQUIRES_ACTION
    assert rzp_res.provider_payment_id.startswith("rzp_ord_")

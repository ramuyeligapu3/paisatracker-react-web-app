try:
    import pytest
except ImportError:
    import contextlib
    class _PytestMock:
        @staticmethod
        @contextlib.contextmanager
        def raises(expected_exception):
            try:
                yield
            except expected_exception:
                pass
            else:
                raise AssertionError(f"Expected {expected_exception} but nothing was raised")
    pytest = _PytestMock()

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
    import hashlib
    service = PayUHashService(key="test_key", salt="test_salt")
    payload = {
        "status": "success",
        "txnid": "tx_123",
        "amount": "100.00",
        "productinfo": "Order_1",
        "firstname": "John",
        "email": "john@example.com",
    }
    # Reverse pattern: salt|status||||||udf5..udf1|email|firstname|productinfo|amount|txnid|key
    seq = (
        f"{service.salt}|{payload['status']}||||||"
        f"|||||"
        f"{payload['email']}|{payload['firstname']}|{payload['productinfo']}|"
        f"{payload['amount']}|{payload['txnid']}|{service.key}"
    )
    payload["hash"] = hashlib.sha512(seq.encode("utf-8")).hexdigest()

    assert service.verify_response_hash(payload) is True

def test_payu_tampered_hash():
    service = PayUHashService(key="test_key", salt="test_salt")
    payload = {
        "status": "success",
        "txnid": "tx_123",
        "amount": "100.00",
        "productinfo": "Order_1",
        "firstname": "John",
        "email": "john@example.com",
        "hash": "tampered_invalid_hash",
    }
    assert service.verify_response_hash(payload) is False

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
def test_gateway_contract_compliance():
    from backend.app.modules.payments.infrastructure.registry import build_default_registry
    registry = build_default_registry()
    assert registry.has("payu") is True
    assert registry.has("razorpay") is True
    assert "payu" in registry.names()
    assert "razorpay" in registry.names()
    assert callable(registry.get_builder("payu"))
    assert callable(registry.get_builder("razorpay"))


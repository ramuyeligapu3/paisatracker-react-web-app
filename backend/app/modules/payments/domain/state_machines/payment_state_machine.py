# backend/app/modules/payments/domain/state_machines/payment_state_machine.py
from typing import Set, Dict
from ..value_objects.enums import PaymentStatus
from ..errors import InvalidPaymentStateError

class PaymentStateMachine:
    
    VALID_TRANSITIONS: Dict[PaymentStatus, Set[PaymentStatus]] = {
        PaymentStatus.CREATED: {
            PaymentStatus.PENDING,
            PaymentStatus.REQUIRES_ACTION,
            PaymentStatus.SUCCESS,
            PaymentStatus.FAILED,
            PaymentStatus.CANCELLED,
            PaymentStatus.EXPIRED,
        },
        PaymentStatus.REQUIRES_ACTION: {
            PaymentStatus.PENDING,
            PaymentStatus.SUCCESS,
            PaymentStatus.FAILED,
            PaymentStatus.CANCELLED,
            PaymentStatus.EXPIRED,
        },
        PaymentStatus.PENDING: {
            PaymentStatus.SUCCESS,
            PaymentStatus.FAILED,
            PaymentStatus.CANCELLED,
            PaymentStatus.EXPIRED,
        },
        PaymentStatus.SUCCESS: {
            PaymentStatus.REFUNDED,
        },
        PaymentStatus.FAILED: set(),
        PaymentStatus.CANCELLED: set(),
        PaymentStatus.EXPIRED: set(),
        PaymentStatus.REFUNDED: set(),
    }

    @classmethod
    def can_transition(cls, current_status: PaymentStatus, target_status: PaymentStatus) -> bool:
        if current_status == target_status:
            return True
        allowed = cls.VALID_TRANSITIONS.get(current_status, set())
        return target_status in allowed

    @classmethod
    def validate_transition(cls, current_status: PaymentStatus, target_status: PaymentStatus) -> None:
        if current_status == target_status:
            return  # Idempotent state transition
            
        allowed = cls.VALID_TRANSITIONS.get(current_status, set())
        if target_status not in allowed:
            raise InvalidPaymentStateError(
                f"Cannot transition payment state from '{current_status.value}' to '{target_status.value}'"
            )

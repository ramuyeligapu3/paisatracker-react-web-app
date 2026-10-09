# backend/app/modules/payments/domain/policies/entitlement_policy.py
from ..value_objects.enums import PaymentStatus

class SubscriptionEntitlementPolicy:
    """
    Domain Policy determining entitlement changes based on payment status.
    """
    @staticmethod
    def should_upgrade(status: PaymentStatus) -> bool:
        return status == PaymentStatus.SUCCESS

    @staticmethod
    def should_revert(status: PaymentStatus) -> bool:
        return status in (PaymentStatus.FAILED, PaymentStatus.REFUNDED, PaymentStatus.EXPIRED, PaymentStatus.CANCELLED)

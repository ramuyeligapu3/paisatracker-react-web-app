"""Payment lifecycle rules. Single source of truth for legal transitions."""
from typing import Dict, FrozenSet

from .enums import PaymentStatus as S
from .exceptions import InvalidPaymentStateError

_T: Dict[S, FrozenSet[S]] = {
    S.CREATED: frozenset({S.PENDING, S.REQUIRES_ACTION, S.SUCCESS, S.FAILED, S.CANCELLED, S.EXPIRED}),
    S.REQUIRES_ACTION: frozenset({S.PENDING, S.SUCCESS, S.FAILED, S.CANCELLED, S.EXPIRED}),
    S.PENDING: frozenset({S.SUCCESS, S.FAILED, S.CANCELLED, S.EXPIRED}),
    S.SUCCESS: frozenset({S.PARTIALLY_REFUNDED, S.REFUNDED}),
    S.PARTIALLY_REFUNDED: frozenset({S.PARTIALLY_REFUNDED, S.REFUNDED}),
    S.FAILED: frozenset(),
    S.CANCELLED: frozenset(),
    S.EXPIRED: frozenset(),
    S.REFUNDED: frozenset(),
}


class PaymentStateMachine:
    VALID_TRANSITIONS = _T

    @classmethod
    def can_transition(cls, current: S, target: S) -> bool:
        return current == target or target in cls._T_get(current)

    @classmethod
    def validate_transition(cls, current: S, target: S) -> None:
        if not cls.can_transition(current, target):
            raise InvalidPaymentStateError(
                f"Cannot transition payment from '{current.value}' to '{target.value}'"
            )

    @classmethod
    def sources_for(cls, target: S) -> FrozenSet[S]:
        """States from which `target` is reachable (excluding target itself).
        Used as the compare-and-set guard in the repository."""
        return frozenset(s for s, outs in _T.items() if target in outs and s != target)

    @staticmethod
    def _T_get(current: S) -> FrozenSet[S]:
        return _T.get(current, frozenset())

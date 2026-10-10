"""Registry of gateway *builders* (Open/Closed: add a provider by registering
one function; no core code changes)."""
from typing import Callable, Dict, List

from ..domain.exceptions import PaymentValidationError
from ..domain.interfaces import PaymentGateway
from .provider import GatewayConfig
from .http import HttpTransport

GatewayBuilder = Callable[[GatewayConfig, HttpTransport], PaymentGateway]


class PaymentGatewayRegistry:
    def __init__(self) -> None:
        self._builders: Dict[str, GatewayBuilder] = {}

    def register(self, name: str, builder: GatewayBuilder) -> None:
        self._builders[name.lower().strip()] = builder

    def get_builder(self, name: str) -> GatewayBuilder:
        key = (name or "").lower().strip()
        if key not in self._builders:
            raise PaymentValidationError(
                f"Unsupported gateway '{name}'. Supported: {self.names()}",
                code="unsupported_gateway")
        return self._builders[key]

    def has(self, name: str) -> bool:
        return (name or "").lower().strip() in self._builders

    def names(self) -> List[str]:
        return sorted(self._builders)


def build_default_registry() -> PaymentGatewayRegistry:
    from .payu.gateway import PayUGateway
    from .razorpay.gateway import RazorpayGateway
    reg = PaymentGatewayRegistry()
    reg.register("payu", PayUGateway.from_config)
    reg.register("razorpay", RazorpayGateway.from_config)
    return reg


gateway_registry = build_default_registry()

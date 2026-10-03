from typing import Dict
from ..domain.interfaces import PaymentGateway
from ..domain.exceptions import PaymentGatewayError

class PaymentGatewayRegistry:
    """
    Registry for managing available PaymentGateway adapters.
    Adheres to Open/Closed Principle: dynamic registration without changing core logic.
    """
    def __init__(self):
        self._gateways: Dict[str, PaymentGateway] = {}

    def register(self, name: str, gateway: PaymentGateway) -> None:
        key = name.lower().strip()
        self._gateways[key] = gateway

    def get(self, name: str) -> PaymentGateway:
        key = (name or "").lower().strip()
        if key not in self._gateways:
            raise PaymentGatewayError(
                f"Payment gateway '{name}' is not registered. Available gateways: {list(self._gateways.keys())}"
            )
        return self._gateways[key]

    def has(self, name: str) -> bool:
        return (name or "").lower().strip() in self._gateways


# Global registry instance
gateway_registry = PaymentGatewayRegistry()

# backend/app/modules/payments/bootstrap/provider_factory.py
from typing import Dict, Optional
from backend.app.models.models import IntegrationSettingsModel
from ..domain.ports import PaymentGateway
from ..domain.errors import PaymentGatewayError
from ..adapters.outbound.providers.payu.gateway import PayUGateway
from ..adapters.outbound.providers.razorpay.gateway import RazorpayGateway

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

async def load_gateway_from_db(provider_name: str) -> PaymentGateway:
    """
    Dynamically loads active payment gateway configuration from MongoDB.
    Reads credentials directly using provider name, api_key, and secret_key.
    """
    key_name = provider_name.lower().strip()
    
    integration = await IntegrationSettingsModel.find_one(
        IntegrationSettingsModel.provider == key_name,
        IntegrationSettingsModel.enabled == True
    )

    if not integration:
        raise PaymentGatewayError(
            f"Payment integration for '{provider_name}' is not enabled or found in database settings."
        )

    creds = integration.credentials or {}
    env = integration.environment or "sandbox"

    if key_name == "payu":
        gateway = PayUGateway(
            key=creds.get("key", ""),
            salt=creds.get("salt", ""),
            environment=env,
            base_url=creds.get("base_url"),
            info_url=creds.get("info_url")
        )
    elif key_name == "razorpay":
        gateway = RazorpayGateway(
            key_id=creds.get("api_key", ""),
            key_secret=creds.get("secret_key", ""),
            base_url=creds.get("base_url")
        )
    else:
        raise PaymentGatewayError(f"Unsupported gateway provider: '{provider_name}'")

    gateway_registry.register(key_name, gateway)
    return gateway

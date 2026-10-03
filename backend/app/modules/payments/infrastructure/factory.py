from typing import Optional
from backend.app.models.models import IntegrationSettingsModel
from ..domain.interfaces import PaymentGateway
from ..domain.exceptions import PaymentGatewayError
from .payu.gateway import PayUGateway
from .razorpay.gateway import RazorpayGateway
from .registry import gateway_registry

async def load_gateway_from_db(provider_name: str) -> PaymentGateway:
    """
    Dynamically loads payment gateway configuration from MongoDB (IntegrationSettingsModel).
    Reads credentials ('key', 'salt', 'client_id', 'client_secret', 'base_url', 'info_url')
    and registers/returns the gateway adapter.
    """
    key_name = provider_name.lower().strip()
    
    # Check database for active integration settings
    integration = await IntegrationSettingsModel.find_one(
        IntegrationSettingsModel.provider == key_name,
        IntegrationSettingsModel.enabled == True
    )

    if not integration:
        # Fallback to registered instance if present
        if gateway_registry.has(key_name):
            return gateway_registry.get(key_name)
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
            key_id=creds.get("key_id", creds.get("client_id", "")),
            key_secret=creds.get("key_secret", creds.get("client_secret", ""))
        )
    else:
        raise PaymentGatewayError(f"Unsupported gateway provider: '{provider_name}'")

    # Register dynamically into runtime registry
    gateway_registry.register(key_name, gateway)
    return gateway

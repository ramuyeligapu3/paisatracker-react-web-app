"""Backward-compatibility shim for the old `load_gateway_from_db` import.
New code should depend on the GatewayResolver port instead."""
from ..domain.interfaces import PaymentGateway


async def load_gateway_from_db(provider_name: str) -> PaymentGateway:
    from ..container import get_container
    return await get_container().provider.get(provider_name)

# backend/app/modules/payments/adapters/outbound/messaging/event_publisher.py
from typing import Dict, Any

class PaymentEventPublisher:
    """
    Outbound adapter for publishing payment domain events.
    """
    async def publish_event(self, event_type: str, payload: Dict[str, Any]) -> None:
        print(f"📢 [EVENT PUBLISHER] Published '{event_type}': {payload}")

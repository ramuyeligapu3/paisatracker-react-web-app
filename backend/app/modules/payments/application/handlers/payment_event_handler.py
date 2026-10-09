# backend/app/modules/payments/application/handlers/payment_event_handler.py
from typing import Dict, Any

class PaymentEventHandler:
    """
    Application Event Handler for Payment status notifications and webhooks.
    """
    async def handle_payment_succeeded(self, payment_id: str, payload: Dict[str, Any]) -> None:
        print(f"🎉 [EVENT HANDLER] Payment Succeeded: {payment_id}")

    async def handle_payment_failed(self, payment_id: str, payload: Dict[str, Any]) -> None:
        print(f"⚠️ [EVENT HANDLER] Payment Failed: {payment_id}")

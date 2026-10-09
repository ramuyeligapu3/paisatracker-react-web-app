# backend/app/modules/payments/workers/webhook_processor.py
import asyncio
from typing import Dict, Any
from ..application.commands.payment_commands import ProcessWebhookCommand
from ..application.services.payment_orchestrator import PaymentOrchestrator

class WebhookProcessorWorker:
    """
    Background worker processing asynchronous webhook payload events from message queues.
    """
    def __init__(self, orchestrator: PaymentOrchestrator):
        self.orchestrator = orchestrator

    async def process_event(self, gateway_name: str, payload: Dict[str, Any], headers: Dict[str, Any]) -> None:
        cmd = ProcessWebhookCommand(
            gateway_name=gateway_name,
            payload=payload,
            headers=headers
        )
        result = await self.orchestrator.execute_process_webhook(cmd)
        print(f"✅ [WORKER] Webhook processed for payment {result.payment_id} status={result.status}")

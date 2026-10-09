# backend/app/modules/payments/workers/refund_processor.py
from ..application.commands.payment_commands import RefundPaymentCommand
from ..application.services.payment_orchestrator import PaymentOrchestrator

class RefundProcessorWorker:
    """
    Background worker processing asynchronous refund queues.
    """
    def __init__(self, orchestrator: PaymentOrchestrator):
        self.orchestrator = orchestrator

    async def process_refund(self, cmd: RefundPaymentCommand) -> None:
        result = await self.orchestrator.execute_refund_payment(cmd)
        print(f"🔄 [REFUND WORKER] Refund processed ID={result.refund_id} status={result.status}")

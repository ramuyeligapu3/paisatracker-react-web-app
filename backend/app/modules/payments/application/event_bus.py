import logging
from collections import defaultdict
from typing import Any, Awaitable, Callable, DefaultDict, List, Type

log = logging.getLogger("payments.events")
Handler = Callable[[Any], Awaitable[None]]


class InProcessEventBus:
    """Tiny async pub/sub. A failing subscriber never breaks the payment flow;
    the reconciler re-publishes events whose side effects did not complete."""

    def __init__(self) -> None:
        self._handlers: DefaultDict[type, List[Handler]] = defaultdict(list)

    def subscribe(self, event_type: Type, handler: Handler) -> None:
        self._handlers[event_type].append(handler)

    async def publish(self, event: Any) -> None:
        for etype, handlers in list(self._handlers.items()):
            if isinstance(event, etype):
                for handler in handlers:
                    try:
                        await handler(event)
                    except Exception:  # noqa: BLE001 - isolate subscribers
                        log.exception("event_handler_failed event=%s handler=%s",
                                      type(event).__name__, getattr(handler, "__name__", handler))

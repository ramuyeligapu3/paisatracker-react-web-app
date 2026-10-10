from datetime import datetime, timezone


def utcnow() -> datetime:
    """Naive UTC 'now' - matches how existing records store timestamps."""
    return datetime.now(timezone.utc).replace(tzinfo=None)

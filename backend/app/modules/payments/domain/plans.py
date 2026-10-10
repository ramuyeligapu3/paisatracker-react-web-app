import re
from typing import Optional

_SUFFIX = re.compile(r"^[0-9a-f]{8}$")


def build_order_id(plan_id: str, suffix: str) -> str:
    return f"plan_{plan_id}_{suffix}"


def plan_id_from_order_id(order_id: Optional[str]) -> Optional[str]:
    """Recover plan id from 'plan_<plan_id>_<8hex>'. Returns None if unknown -
    never guess a plan (the old code defaulted to 'pro', i.e. granted access)."""
    if not order_id:
        return None
    parts = order_id.split("_")
    if len(parts) >= 3 and parts[0] == "plan" and _SUFFIX.match(parts[-1]):
        return "_".join(parts[1:-1])
    return None

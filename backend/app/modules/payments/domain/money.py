"""Money helpers. All amounts are Decimal; gateways get integer minor units.

Never use float for money: 0.1 + 0.2 != 0.3, and int(499.99 * 100) == 49998.
"""
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any

_ZERO_DECIMAL = {
    "BIF", "CLP", "DJF", "GNF", "JPY", "KMF", "KRW", "MGA",
    "PYG", "RWF", "UGX", "VND", "VUV", "XAF", "XOF", "XPF",
}
_THREE_DECIMAL = {"BHD", "IQD", "JOD", "KWD", "LYD", "OMR", "TND"}


def currency_exponent(currency: str) -> int:
    code = (currency or "INR").upper()
    if code in _ZERO_DECIMAL:
        return 0
    if code in _THREE_DECIMAL:
        return 3
    return 2


def to_decimal(value: Any) -> Decimal:
    if isinstance(value, Decimal):
        return value
    try:
        return Decimal(str(value).strip())  # str() avoids binary-float artefacts
    except (InvalidOperation, ValueError) as exc:
        raise ValueError(f"Invalid monetary amount: {value!r}") from exc


def quantize(amount: Any, currency: str = "INR") -> Decimal:
    exp = currency_exponent(currency)
    return to_decimal(amount).quantize(Decimal(1).scaleb(-exp), rounding=ROUND_HALF_UP)


def to_minor_units(amount: Any, currency: str = "INR") -> int:
    """Decimal -> integer paise/cents. Rejects sub-minor-unit precision."""
    dec = to_decimal(amount)
    q = quantize(dec, currency)
    if q != dec:
        raise ValueError(f"Amount {dec} has more precision than {currency} allows")
    return int(q.scaleb(currency_exponent(currency)))


def from_minor_units(minor: int, currency: str = "INR") -> Decimal:
    return quantize(Decimal(int(minor)).scaleb(-currency_exponent(currency)), currency)


def format_amount(amount: Any, currency: str = "INR") -> str:
    """Wire format used by gateways such as PayU: '499.00'."""
    return f"{quantize(amount, currency):f}"


def amounts_equal(a: Any, b: Any, currency: str = "INR") -> bool:
    return quantize(a, currency) == quantize(b, currency)

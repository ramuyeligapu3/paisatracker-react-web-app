import hashlib
import hmac
from typing import Any


class PayUHashService:
    """PayU SHA-512 signing and reverse-hash verification."""

    def __init__(self, key: str = "", salt: str = ""):
        self.key = key
        self.salt = salt

    @staticmethod
    def _sha512(s: str) -> str:
        return hashlib.sha512(s.encode("utf-8")).hexdigest().lower()

    def generate_payment_hash(self, *, txnid: str, amount: str, productinfo: str,
                              firstname: str, email: str, udf1: str = "", udf2: str = "",
                              udf3: str = "", udf4: str = "", udf5: str = "") -> str:
        # key|txnid|amount|productinfo|firstname|email|udf1..udf5||||||salt
        return self._sha512(
            f"{self.key}|{txnid}|{amount}|{productinfo}|{firstname}|{email}|"
            f"{udf1}|{udf2}|{udf3}|{udf4}|{udf5}||||||{self.salt}")

    def generate_command_hash(self, command: str, var1: str) -> str:
        return self._sha512(f"{self.key}|{command}|{var1}|{self.salt}")

    def verify_response_hash(self, payload: dict) -> bool:
        """salt|status||||||udf5..udf1|email|firstname|productinfo|amount|txnid|key
        (prefixed with additionalCharges| when present)."""
        g = lambda k: str(payload.get(k, "") or "")  # noqa: E731
        seq = (f"{self.salt}|{g('status')}||||||{g('udf5')}|{g('udf4')}|{g('udf3')}|{g('udf2')}|"
               f"{g('udf1')}|{g('email')}|{g('firstname')}|{g('productinfo')}|{g('amount')}|"
               f"{g('txnid')}|{self.key}")
        if g("additionalCharges"):
            seq = f"{g('additionalCharges')}|{seq}"
        received = g("hash").lower()
        return bool(received) and hmac.compare_digest(self._sha512(seq), received)

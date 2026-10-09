# backend/app/modules/payments/adapters/outbound/providers/payu/hash.py
import hashlib
from typing import Dict, Any

class PayUHashService:
    """PayU SHA-512 Hash Generation and Reverse Verification Service."""

    def __init__(self, key: str = "", salt: str = ""):
        self.key = key
        self.salt = salt

    def generate_payment_hash(
        self,
        txnid: str,
        amount: Any,
        productinfo: str,
        firstname: str,
        email: str,
        key: str = "",
        salt: str = "",
        udf1: str = "",
        udf2: str = "",
        udf3: str = "",
        udf4: str = "",
        udf5: str = ""
    ) -> str:
        """
        PayU Initiation Sequence:
        SHA512(key|txnid|amount|productinfo|firstname|email|udf1|udf2|udf3|udf4|udf5||||||salt)
        """
        k = key or self.key
        s = salt or self.salt
        amount_str = f"{float(amount):.2f}" if isinstance(amount, (float, int)) else str(amount)
        hash_sequence = f"{k}|{txnid}|{amount_str}|{productinfo}|{firstname}|{email}|{udf1}|{udf2}|{udf3}|{udf4}|{udf5}||||||{s}"
        return hashlib.sha512(hash_sequence.encode('utf-8')).hexdigest().lower()

    def generate_command_hash(
        self,
        command: str,
        var1: str,
        key: str = "",
        salt: str = ""
    ) -> str:
        """
        PayU Web API command hash:
        SHA512(key|command|var1|salt)
        """
        k = key or self.key
        s = salt or self.salt
        hash_sequence = f"{k}|{command}|{var1}|{s}"
        return hashlib.sha512(hash_sequence.encode('utf-8')).hexdigest().lower()

    def verify_response_hash(
        self,
        received_hash: str = "",
        status: str = "",
        txnid: str = "",
        amount: Any = "0.00",
        productinfo: str = "",
        firstname: str = "",
        email: str = "",
        udf1: str = "",
        udf2: str = "",
        udf3: str = "",
        udf4: str = "",
        udf5: str = "",
        additional_charges: str = None,
        key: str = "",
        salt: str = "",
        response_dict: Dict[str, Any] = None
    ) -> bool:
        """
        PayU Response Reverse Sequence:
        SHA512(salt|status||||||udf5|udf4|udf3|udf2|udf1|email|firstname|productinfo|amount|txnid|key)
        """
        if response_dict:
            status = response_dict.get("status", status)
            firstname = response_dict.get("firstname", firstname)
            amount = response_dict.get("amount", amount)
            txnid = response_dict.get("txnid", txnid)
            received_hash = response_dict.get("hash", received_hash)
            key = response_dict.get("key", key)
            productinfo = response_dict.get("productinfo", productinfo)
            email = response_dict.get("email", email)
            udf1 = response_dict.get("udf1", udf1)
            udf2 = response_dict.get("udf2", udf2)
            udf3 = response_dict.get("udf3", udf3)
            udf4 = response_dict.get("udf4", udf4)
            udf5 = response_dict.get("udf5", udf5)
            additional_charges = response_dict.get("additionalCharges", additional_charges)

        k = key or self.key
        s = salt or self.salt

        if additional_charges:
            hash_sequence = f"{additional_charges}|{s}|{status}||||||{udf5}|{udf4}|{udf3}|{udf2}|{udf1}|{email}|{firstname}|{productinfo}|{amount}|{txnid}|{k}"
        else:
            hash_sequence = f"{s}|{status}||||||{udf5}|{udf4}|{udf3}|{udf2}|{udf1}|{email}|{firstname}|{productinfo}|{amount}|{txnid}|{k}"

        calculated_hash = hashlib.sha512(hash_sequence.encode('utf-8')).hexdigest().lower()
        return calculated_hash == (received_hash or "").lower()

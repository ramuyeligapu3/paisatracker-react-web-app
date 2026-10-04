import httpx
import json
from typing import Dict, Any, Optional
from ...domain.exceptions import PaymentGatewayError, PaymentTimeoutError

class PayUClient:
    def __init__(
        self,
        key: str,
        salt: str,
        base_url: Optional[str] = None,
        info_url: Optional[str] = None,
        environment: str = "test"
    ):
        self.key = key
        self.salt = salt
        self.environment = environment
        
        if base_url:
            self.base_url = base_url
        else:
            self.base_url = "https://secure.payu.in" if environment in ("production", "live") else "https://test.payu.in"

        if info_url:
            self.info_url = info_url
        else:
            self.info_url = "https://info.payu.in/merchant/postservice.php" if environment in ("production", "live") else "https://test.payu.in/merchant/postservice.php"

    def _log_request(self, endpoint_name: str, url: str, payload: Dict[str, Any]):
        print("\n" + "="*80)
        print(f"🚀 [PAYU OUTGOING REQUEST] -> {endpoint_name.upper()}")
        print(f"URL: {url}")
        # Print sanitized payload (omitting full secrets)
        printable_payload = payload.copy()
        if "salt" in printable_payload:
            printable_payload["salt"] = "***MASKED***"
        print(f"PAYLOAD BODY: {json.dumps(printable_payload, indent=2, default=str)}")
        print("="*80 + "\n")

    def _log_response(self, endpoint_name: str, status_code: int, response_data: Any):
        print("\n" + "="*80)
        print(f"📥 [PAYU INCOMING RESPONSE] <- {endpoint_name.upper()}")
        print(f"STATUS CODE: {status_code}")
        print(f"RESPONSE BODY: {json.dumps(response_data, indent=2, default=str)}")
        print("="*80 + "\n")

    async def initiate_payment(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        """
        PayU Hosted Checkout payment initiation request setup.
        For S2S UPI Intent (txn_s2s_flow="4"), makes an HTTP POST call to PayU server-to-server.
        """
        target_url = f"{self.base_url}/_payment"
        self._log_request("initiate_payment", target_url, payload)
        
        # If this is S2S UPI Intent flow (txn_s2s_flow == "4"), perform server-to-server HTTP POST
        if str(payload.get("txn_s2s_flow")) == "4":
            try:
                async with httpx.AsyncClient(timeout=15.0) as client:
                    response = await client.post(target_url, data=payload)
                    self._log_response("initiate_payment_s2s", response.status_code, response.text[:500])
                    
                    intent_uri_data = None
                    deeplink = None
                    res_json = {}
                    
                    try:
                        res_json = response.json()
                        if isinstance(res_json, dict):
                            intent_uri_data = (
                                res_json.get("intentURIData") or 
                                res_json.get("result", {}).get("intentURIData") or
                                res_json.get("package_name") or
                                res_json.get("deeplink")
                            )
                            deeplink = res_json.get("deeplink") or intent_uri_data
                    except Exception:
                        pass
                    
                    # If response is HTML or text, search for intentURIData or upi:// or intent:// patterns
                    if not intent_uri_data and response.text:
                        import re
                        match = re.search(r'intentURIData["\']?\s*[:=]\s*["\']([^"\']+)["\']', response.text)
                        if match:
                            intent_uri_data = match.group(1)
                        else:
                            upi_match = re.search(r'(upi://pay\?[^\s"\'<>]+)', response.text)
                            if upi_match:
                                intent_uri_data = upi_match.group(1)

                    result = {
                        "redirect_url": target_url,
                        "form_params": payload,
                        "intentURIData": intent_uri_data,
                        "deeplink": deeplink or intent_uri_data,
                        "raw_response": res_json or response.text
                    }
                    return result
            except Exception as e:
                print(f"⚠️ [PAYU S2S HTTP POST WARNING]: {str(e)}")

        result = {
            "redirect_url": target_url,
            "form_params": payload
        }
        self._log_response("initiate_payment", 200, result)
        return result

    async def verify_payment(self, txnid: str, hash_value: str) -> Dict[str, Any]:
        """
        PayU postservice API for verifying transaction status.
        """
        payload = {
            "key": self.key,
            "command": "verify_payment",
            "var1": txnid,
            "hash": hash_value
        }
        target_url = f"{self.info_url}?form=2"
        self._log_request("verify_payment", target_url, payload)
        
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.post(target_url, data=payload)
                res_data = response.json()
                self._log_response("verify_payment", response.status_code, res_data)
                response.raise_for_status()
                return res_data
        except httpx.TimeoutException:
            print(f"❌ [PAYU TIMEOUT] verify_payment for txnid: {txnid}")
            raise PaymentTimeoutError(f"PayU verification API timed out for txnid: {txnid}")
        except Exception as e:
            print(f"❌ [PAYU ERROR] verify_payment: {str(e)}")
            raise PaymentGatewayError(f"PayU verification API error: {str(e)}")

    async def initiate_refund(self, txnid: str, amount: str, hash_value: str) -> Dict[str, Any]:
        """
        PayU cancel_refund_transaction postservice API command.
        """
        payload = {
            "key": self.key,
            "command": "cancel_refund_transaction",
            "var1": txnid,
            "var2": txnid,
            "var3": amount,
            "hash": hash_value
        }
        target_url = f"{self.info_url}?form=2"
        self._log_request("initiate_refund", target_url, payload)
        
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.post(target_url, data=payload)
                res_data = response.json()
                self._log_response("initiate_refund", response.status_code, res_data)
                response.raise_for_status()
                return res_data
        except httpx.TimeoutException:
            print(f"❌ [PAYU TIMEOUT] initiate_refund for txnid: {txnid}")
            raise PaymentTimeoutError(f"PayU refund API timed out for txnid: {txnid}")
        except Exception as e:
            print(f"❌ [PAYU ERROR] initiate_refund: {str(e)}")
            raise PaymentGatewayError(f"PayU refund API error: {str(e)}")

    async def validate_vpa(self, vpa: str, hash_value: str) -> Dict[str, Any]:
        """
        Step 1: Validate VPA API (command=validateVPA).
        """
        payload = {
            "key": self.key,
            "command": "validateVPA",
            "var1": vpa,
            "hash": hash_value
        }
        target_url = f"{self.info_url}?form=2"
        self._log_request("validate_vpa", target_url, payload)
        
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.post(target_url, data=payload)
                res_data = response.json()
                self._log_response("validate_vpa", response.status_code, res_data)
                response.raise_for_status()
                return res_data
        except Exception as e:
            print(f"❌ [PAYU ERROR] validate_vpa: {str(e)}")
            raise PaymentGatewayError(f"PayU VPA validation API error: {str(e)}")

# backend/app/modules/payments/adapters/outbound/providers/razorpay/client.py
import httpx
import json
from typing import Dict, Any, Optional
from .....domain.errors import PaymentGatewayError, PaymentTimeoutError

class RazorpayClient:
    """
    HTTP Client for Razorpay REST APIs using httpx.AsyncClient.
    """
    def __init__(
        self,
        key_id: str,
        key_secret: str,
        base_url: Optional[str] = None
    ):
        self.key_id = key_id
        self.key_secret = key_secret
        self.base_url = str(base_url or "").rstrip("/")

    def _log_request(self, endpoint_name: str, url: str, payload: Dict[str, Any]):
        print("\n" + "="*80)
        print(f"🚀 [RAZORPAY HTTP OUTGOING REQUEST] -> {endpoint_name.upper()}")
        print(f"URL: {url}")
        print(f"PAYLOAD BODY: {json.dumps(payload, indent=2, default=str)}")
        print("="*80 + "\n")

    def _log_response(self, endpoint_name: str, status_code: int, response_data: Any):
        print("\n" + "="*80)
        print(f"📥 [RAZORPAY HTTP INCOMING RESPONSE] <- {endpoint_name.upper()}")
        print(f"STATUS CODE: {status_code}")
        print(f"RESPONSE BODY: {json.dumps(response_data, indent=2, default=str)}")
        print("="*80 + "\n")

    async def create_order(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        """
        Creates an order on Razorpay server (POST /v1/orders).
        """
        url = f"{self.base_url}/orders"
        self._log_request("create_order", url, payload)
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.post(
                    url,
                    json=payload,
                    auth=(self.key_id, self.key_secret),
                    headers={"Content-Type": "application/json"}
                )
                res_data = response.json()
                self._log_response("create_order", response.status_code, res_data)
                response.raise_for_status()
                return res_data
        except httpx.TimeoutException:
            print(f"❌ [RAZORPAY TIMEOUT] create_order")
            raise PaymentTimeoutError("Razorpay order creation API timed out.")
        except Exception as e:
            print(f"❌ [RAZORPAY ERROR] create_order: {str(e)}")
            raise PaymentGatewayError(f"Razorpay order creation API error: {str(e)}")

    async def fetch_payment(self, payment_id: str) -> Dict[str, Any]:
        """
        Fetches payment status details from Razorpay (GET /v1/payments/{payment_id}).
        """
        url = f"{self.base_url}/payments/{payment_id}"
        self._log_request("fetch_payment", url, {})
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(
                    url,
                    auth=(self.key_id, self.key_secret)
                )
                res_data = response.json()
                self._log_response("fetch_payment", response.status_code, res_data)
                response.raise_for_status()
                return res_data
        except httpx.TimeoutException:
            print(f"❌ [RAZORPAY TIMEOUT] fetch_payment: {payment_id}")
            raise PaymentTimeoutError(f"Razorpay fetch payment timed out for ID: {payment_id}")
        except Exception as e:
            print(f"❌ [RAZORPAY ERROR] fetch_payment: {str(e)}")
            raise PaymentGatewayError(f"Razorpay fetch payment error: {str(e)}")

    async def fetch_order(self, order_id: str) -> Dict[str, Any]:
        """
        Fetches order status details from Razorpay (GET /v1/orders/{order_id}).
        """
        url = f"{self.base_url}/orders/{order_id}"
        self._log_request("fetch_order", url, {})
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(
                    url,
                    auth=(self.key_id, self.key_secret)
                )
                res_data = response.json()
                self._log_response("fetch_order", response.status_code, res_data)
                response.raise_for_status()
                return res_data
        except httpx.TimeoutException:
            print(f"❌ [RAZORPAY TIMEOUT] fetch_order: {order_id}")
            raise PaymentTimeoutError(f"Razorpay fetch order timed out for ID: {order_id}")
        except Exception as e:
            print(f"❌ [RAZORPAY ERROR] fetch_order: {str(e)}")
            raise PaymentGatewayError(f"Razorpay fetch order error: {str(e)}")

    async def fetch_order_payments(self, order_id: str) -> Dict[str, Any]:
        """
        Fetches payment attempts associated with a Razorpay order (GET /v1/orders/{order_id}/payments).
        """
        url = f"{self.base_url}/orders/{order_id}/payments"
        self._log_request("fetch_order_payments", url, {})
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(
                    url,
                    auth=(self.key_id, self.key_secret)
                )
                res_data = response.json()
                self._log_response("fetch_order_payments", response.status_code, res_data)
                response.raise_for_status()
                return res_data
        except httpx.TimeoutException:
            print(f"❌ [RAZORPAY TIMEOUT] fetch_order_payments: {order_id}")
            raise PaymentTimeoutError(f"Razorpay fetch order payments timed out for ID: {order_id}")
        except Exception as e:
            print(f"❌ [RAZORPAY ERROR] fetch_order_payments: {str(e)}")
            raise PaymentGatewayError(f"Razorpay fetch order payments error: {str(e)}")

    async def initiate_refund(self, payment_id: str, amount_paise: Optional[int] = None, reason: Optional[str] = None) -> Dict[str, Any]:
        """
        Initiates a payment refund on Razorpay (POST /v1/payments/{payment_id}/refund).
        """
        url = f"{self.base_url}/payments/{payment_id}/refund"
        payload = {}
        if amount_paise and amount_paise > 0:
            payload["amount"] = amount_paise
        if reason:
            payload["notes"] = {"reason": reason}

        self._log_request("initiate_refund", url, payload)
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.post(
                    url,
                    json=payload,
                    auth=(self.key_id, self.key_secret),
                    headers={"Content-Type": "application/json"}
                )
                res_data = response.json()
                self._log_response("initiate_refund", response.status_code, res_data)
                response.raise_for_status()
                return res_data
        except httpx.TimeoutException:
            print(f"❌ [RAZORPAY TIMEOUT] initiate_refund: {payment_id}")
            raise PaymentTimeoutError(f"Razorpay refund API timed out for payment ID: {payment_id}")
        except Exception as e:
            print(f"❌ [RAZORPAY ERROR] initiate_refund: {str(e)}")
            raise PaymentGatewayError(f"Razorpay refund API error: {str(e)}")

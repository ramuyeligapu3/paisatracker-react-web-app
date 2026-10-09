# backend/app/modules/payments/application/queries/payment_queries.py
from typing import Optional
from pydantic import BaseModel

class GetPaymentStatusQuery(BaseModel):
    payment_id: str

class GetCustomerPaymentsQuery(BaseModel):
    customer_id: str
    limit: int = 50

class ListAllPaymentsQuery(BaseModel):
    page: int = 1
    limit: int = 20
    status: Optional[str] = None

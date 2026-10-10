# Required model + index changes

The repository (`repositories/payment_repository.py`) relies on a few extra fields and
unique indexes. These are the **only** changes needed outside this folder.

## 1. `PaymentRecordModel` (add fields)

```python
metadata: Dict[str, Any] = Field(default_factory=dict)      # {"plan_id": "pro"} - explicit, replaces parsing order_id
refunded_minor: int = 0                                     # total refunded, integer paise (exact, safe for $inc)
refund_ids: List[str] = Field(default_factory=list)         # gateway refund ids already counted (dedupe)
entitlement_state: Optional[str] = None                     # None | "applied" | "revoked"
```
`status` must be stored as a plain string (a `str` Enum already is). Existing rows need no backfill.

## 2. `PaymentEventRecordModel` (add field)

```python
event_key: Optional[str] = None     # gateway event id; dedupes redelivered webhooks
```

## 3. Indexes

Either call `await ensure_payment_indexes()` once at startup (idempotent), or run:

```js
db.payment_records.createIndex({payment_id: 1}, {unique: true, name: "uniq_payment_id"})
db.payment_records.createIndex({customer_id: 1, idempotency_key: 1},
  {unique: true, name: "uniq_customer_idempotency",
   partialFilterExpression: {idempotency_key: {$type: "string"}}})
db.payment_records.createIndex({gateway: 1, provider_payment_id: 1})
db.payment_records.createIndex({status: 1, updated_at: 1})
db.payment_records.createIndex({customer_id: 1, created_at: -1})
db.payment_events.createIndex({gateway: 1, event_key: 1},
  {unique: true, name: "uniq_gateway_event",
   partialFilterExpression: {event_key: {$type: "string"}}})
db.payment_events.createIndex({payment_id: 1})
```
(Use your real collection names.) **Before** creating the unique indexes, check for existing
duplicates - index creation fails if any exist:

```js
db.payment_records.aggregate([{$group:{_id:"$payment_id",n:{$sum:1}}},{$match:{n:{$gt:1}}}])
```
The idempotency index changed from *global* to *per customer*: one user's key can no longer
collide with, or reveal, another user's payment.

## 4. Integration settings (Razorpay)

Add `webhook_secret` to the Razorpay integration credentials (the secret you set on the
webhook in the Razorpay dashboard - **not** the API key secret). Without it, Razorpay
webhooks are refused with HTTP 503 (fail-closed) so Razorpay keeps retrying until you fix it.

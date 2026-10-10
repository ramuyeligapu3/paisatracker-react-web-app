# What changed, and what to check before deploying

## Security & correctness bugs fixed

| # | Where (old code) | Problem | Now |
|---|---|---|---|
| 1 | `razorpay/gateway.process_webhook` | **No signature check** (`signature_valid=True` hard-coded) - anyone could POST "payment.captured" and get a paid plan | HMAC-SHA256 over the raw body with `webhook_secret`, constant-time compare, fail-closed |
| 2 | `router.get_payment_status`, `verify_payment` | Unauthenticated; any `payment_id` readable/verifiable (IDOR) | Auth + ownership; foreign ids return 404 |
| 3 | `router.create_payment` | Fell back to **client-supplied amount** when plan lookup failed / price was 0 | Price only from plan catalog; unknown/inactive/free plans rejected |
| 4 | `entities.resolve_plan_code` | `plan_pro_ab12cd34` -> `pro_ab12cd34`; this garbage was **written to `user.plan_id`** | `plan_id` stored explicitly in payment metadata; parser fixed and never guesses |
| 5 | `sync_user_subscription` | Any FAILED payment **downgraded a paying user to free**; any refund (even partial) did too | Failures never touch entitlements; only a *full* refund revokes, and only if it is still the user's plan |
| 6 | `razorpay.verify_payment` | `authorized` counted as paid; "not paid yet" became FAILED; bad signature marked payment FAILED (attacker could fail others' payments) | Order `paid` = success; pending stays pending; bad signature raises and changes nothing |
| 7 | `razorpay.create_payment` | Silently **simulated** an order (fake `merchant@razorpay` UPI link) when the API call failed | Real error is raised; payment marked FAILED |
| 8 | Razorpay webhook `payment.failed` | Failed the whole order although the customer can retry on the same order | Informational only; order fails only via expiry |
| 9 | status updates | read-modify-write -> racing webhooks could double-process / overwrite | Atomic compare-and-set; side effects fire only for the winner |
| 10 | `create_payment` idempotency | check-then-insert race; key global across users; `buy-plan` key derived from a fresh uuid (useless) | Unique per-customer index, race handled, conflicting reuse -> 409, client sends the key |
| 11 | webhook audit | dedupe by entity id would merge distinct events; no replay protection | Dedupe on gateway event id; processing is idempotent |
| 12 | `payu_checkout_page` | Raw values interpolated into HTML (XSS); "failsafe" re-signed with different params | Everything escaped, https-only target, CSP, no re-signing |
| 13 | `payu_callback` | Trusted browser-supplied `status` | Hash verified, state advanced server-side, redirect carries *our* status |
| 14 | `payu` refund | Used `txnid` instead of PayU id (`mihpayid`) and reused it as token -> 2nd partial refund impossible | `mihpayid` persisted from callbacks/verify; unique token per attempt |
| 15 | `payu/mapper` | `status in ("expired")` was a *substring* test (`"x"` matched) | Fixed; `userCancelled` mapped |
| 16 | money | `float` + `int(amount*100)` (19.99 -> 1998 paise) | `Decimal` end-to-end, integer minor units, sub-paisa amounts rejected |
| 17 | logging | `print()` of full payloads incl. emails/phones/hashes | `logging` with ids only; audit payloads redacted |
| 18 | gateway loading | Rebuilt per call and mutated a global registry; new `httpx.Client` per request | TTL-cached provider, shared connection pool |
| 19 | amount trust | Never compared the gateway-reported amount | SUCCESS requires gateway amount == stored amount |
| 20 | crash safety | Payment could be SUCCESS but plan never granted (errors swallowed with `print`) | Event + `entitlement_state` + reconciler re-drives it |

## Behaviour changes that clients / ops must know

1. **`/{id}/status` and `/{id}/verify` now require the Bearer token** (they were open).
2. **`POST /payments`**: `amount`, `customer_*` are ignored; send `plan_id` (or legacy `order_id`
   `plan_<id>_<8hex>`). `order_id` in the response is server-generated.
3. **Send `Idempotency-Key`** (8-64 chars) on `/buy-plan` to get double-tap protection.
4. **Razorpay**: no more fake `deeplink`; use `raw_reference.{rzp_order_id,key_id,amount,currency}`
   with Checkout.js. Add `webhook_secret` to credentials (see MODEL_CHANGES.md).
5. **Error codes**: gateway failures are 502/503/504 (were 400); body `detail` is still a string and
   a stable code is in the `X-Payment-Error-Code` header.
6. **PayU callback redirect**: `status` query param is now our status (`success`, `failure`, `pending`,
   `cancelled`, `expired`, or `unverified`/`error`). Keep polling `/status` as the source of truth.
7. **Refunds**: partial refunds supported; response `status` can be `partially_refunded`.
8. **Imports**: `infrastructure.factory.load_gateway_from_db` still works (shim);
   `gateway_registry` is now a *builder* registry; `resolve_plan_code` is a deprecated alias.
9. `PaymentStatus` gained `partially_refunded`.

## Wiring (once)

```python
# app startup / lifespan
from backend.app.modules.payments.repositories.indexes import ensure_payment_indexes
from backend.app.modules.payments.container import shutdown_payments

@asynccontextmanager
async def lifespan(app):
    await init_beanie(...)
    await ensure_payment_indexes()
    yield
    await shutdown_payments()          # closes pooled HTTP connections
```
Schedule `await get_container().reconciler.run()` every 2-5 minutes (APScheduler / Celery beat / cron),
or call `POST /payments/admin/reconcile`. Optional settings read via `getattr`: `PUBLIC_API_URL`, `API_PREFIX` (default `/api`).

## Rollout order

1. Deploy model fields + indexes (additive, safe). 2. Add Razorpay `webhook_secret`.
3. Deploy code. 4. Ship client change for Bearer token on status/verify (if not already sent).
5. Turn on the reconciler. Old rows are untouched (the reconciler only looks at the last 24 h).

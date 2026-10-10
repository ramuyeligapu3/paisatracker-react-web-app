# payments

Provider-independent payments module (FastAPI + MongoDB/Beanie). Hexagonal / clean architecture:
the business rules never import a gateway SDK, an ORM or a web framework.

```
router.py ─────────────► application/            ◄── domain/ (pure Python: entities, money,
(HTTP only)               PaymentService               state machine, events, PORTS)
container.py              CheckoutService                     ▲
(composition root)        ReconciliationService               │ implements ports
                          EntitlementSubscriber ◄─ events     │
                                                    ┌─────────┴───────────┐
                                                    │ infrastructure/     │ repositories/
                                                    │  payu/  razorpay/   │  PaymentRepository
                                                    │  http, provider,    │  (Beanie, atomic CAS)
                                                    │  registry, adapters │
                                                    └─────────────────────┘
```
Dependency rule (enforced by `tests/test_architecture.py`): `domain` ← `application` ← `infrastructure`/`repositories`/`router`.
Only `repositories/` and `infrastructure/app_adapters.py` touch `backend.app.models`.

## Request flows

**Buy a plan** `POST /payments/buy-plan` → `CheckoutService` (plan price from catalog, customer from auth,
`plan_id` in metadata) → `PaymentService.create_payment` (idempotency → record `CREATED` → gateway →
`REQUIRES_ACTION`) → redirect/deeplink/Checkout.js data.

**Money confirmed** (webhook, browser callback, `/verify`, `/status` polling, reconciler all share ONE pipeline):
`gateway adapter` verifies authenticity + normalises → `_apply_observation` (state machine, amount check,
atomic CAS) → `PaymentSucceeded` event → `EntitlementSubscriber` grants plan → `entitlement_state="applied"`.
If a step crashes, the reconciler re-drives it; every step is idempotent.

**Refund** (admin) → bounds check against refundable balance → gateway → counted once per gateway refund id →
`partially_refunded` / `refunded` → full refund revokes the plan (only if it is still the user's plan).

## Add a new gateway (e.g. Stripe) - no core changes

1. `infrastructure/stripe/gateway.py`: subclass `PaymentGateway` (`create_payment`, `verify_payment`,
   `parse_webhook`, `refund_payment`) and add `from_config(cfg, transport)`. Use `GatewayHttpClient`
   (retries only for idempotent calls) and map provider statuses to `PaymentStatus`.
2. `registry.py`: `reg.register("stripe", StripeGateway.from_config)`.
3. Add an enabled integration row (`provider="stripe"`, credentials) in your settings collection.
4. Copy `tests/test_gateways.py` patterns (fake transport, signature tests).

Gateway author rules: authenticate every webhook over the **raw body**; never infer FAILED from "not paid
yet" (return PENDING); return `status=None` for informational events; return amounts as `Decimal`.

## Design decisions (staff-level summary)

* **One state machine**, atomic compare-and-set in the DB → safe under concurrent webhooks/workers.
* **Idempotency at every layer**: client key (per customer, unique index), webhook event dedupe,
  refund-id dedupe, deterministic PayU refund token, idempotent entitlement grant.
* **Never trust the client or the redirect**: price, identity, provider id, status all server-side.
* **Money is `Decimal` / integer minor units** end to end.
* **Retries only where safe**; money-moving calls (create order, refund) are never auto-retried.
* **Side effects via domain events**; payments module knows nothing about plans/users.
* **Self-healing**: reconciler (stale pending → ask gateway → expire; failed entitlement → replay).
* **Observability-ready**: structured `logging` (`payments.*` loggers), no secrets/PII, stable error codes.

## Tests

Pure-stdlib (no pip installs needed) - 82 tests: domain, state machine, both gateways (signatures, mapping,
refunds), HTTP retry rules, provider cache, service concurrency/idempotency/refund/reconcile, architecture rules.

```bash
# from the directory that CONTAINS this folder (e.g. backend/app/modules):
python -m unittest discover -s payments/tests -t .
```

## Known limits / not verified here

* `repositories/payment_repository.py`, `app_adapters.py`, `router.py`, `schemas/`, and `HttpxTransport` need
  fastapi/beanie/httpx/Mongo, which were unavailable where this was built: they are syntax-checked and
  reviewed but **not integration-tested**. Run an end-to-end sandbox payment (PayU + Razorpay) before prod.
* PayU defaults (sandbox/production URLs, refund `var1/var2/var3` semantics) follow PayU's public docs from
  memory - confirm against your PayU dashboard docs. Configured `base_url`/`info_url` still override defaults.
* Razorpay refunds have no gateway-side idempotency token, so two simultaneous admin clicks could double-refund;
  the refundable-balance check bounds the damage. A per-payment lock is the next hardening step.
* Not included (future work): circuit breaker, outbox table instead of in-process events, subscription
  renewal/expiry dates, rate limiting on public endpoints, metrics (Prometheus/OpenTelemetry).

# 🛡️ PaisaTracker Payments Module: Architecture, Integration & Testing Guide

> [!IMPORTANT]
> This master document details the complete internal architecture, cryptographic security specifications, end-to-end sequence flows, file-by-file implementations, embedded mobile native WebView mechanics, localtunnel networking, and official test credentials for the **PaisaTracker Payments Engine**.

---

## 📐 1. Architectural Blueprint: Hexagonal & Domain-Driven Design (DDD)

The module enforces strict separation of concerns using **Hexagonal Architecture (Ports & Adapters)** and **Domain-Driven Design (DDD)**.

```mermaid
graph TD
    subgraph Inbound Adapters ["1. Inbound Adapters (Driving)"]
        HTTPController["router.py<br/>(FastAPI REST Endpoints)"]
        BridgePages["checkout_page.py<br/>(HTML Bridges for Razorpay & PayU)"]
    end

    subgraph Application Layer ["2. Application Layer (Use Cases)"]
        PaymentService["application/payment_service.py<br/>(Domain Workflows & Subscription Sync)"]
        CheckoutUseCase["application/checkout_usecase.py<br/>(Order & Plan Initiation)"]
    end

    subgraph Domain Core ["3. Core Domain (Pure Business Logic)"]
        DomainEntities["domain/entities.py<br/>(CreatePaymentRequest, WebhookResult, etc.)"]
        ValueObjects["domain/enums.py<br/>(PaymentStatus, PaymentMethod)"]
        StateMachine["domain/state_machine.py<br/>(Valid Transition Rules)"]
        GatewayPort["domain/interfaces.py<br/>(PaymentGateway Abstract Port)"]
    end

    subgraph Outbound Adapters ["4. Outbound Adapters (Driven)"]
        PayUAdapter["infrastructure/payu/<br/>(PayUGateway, PayUClient, PayUHash)"]
        RazorpayAdapter["infrastructure/razorpay/<br/>(RazorpayGateway, RazorpayClient)"]
        PersistenceRepo["repositories/payment_repository.py<br/>(MongoDB / Beanie Repo)"]
    end

    HTTPController --> Application Layer
    BridgePages --> HTTPController
    Application Layer --> Domain Core
    Application Layer --> Outbound Adapters
    GatewayPort <|.. PayUAdapter
    GatewayPort <|.. RazorpayAdapter
```

---

## 📱 2. Mobile In-Screen Native Embedded WebView Architecture

In the React Native Mobile App (`mobile/src/screens/PaymentScreen.js`), payments execute **100% inside an embedded native modal** without popping open external browsers or leaving the app layout:

```mermaid
sequenceDiagram
participant Mobile as Mobile App (PaymentScreen.js)
participant Backend as FastAPI Server (router.py)
participant Gateway as PayU / Razorpay Gateway

Mobile->>Backend: POST /api/payments/buy-plan { plan_id, gateway, upi_app }
Backend->>Gateway: Create Order / Initiate Payment Session
Gateway-->>Backend: Return Order Details & Form Tokens
Backend-->>Mobile: Return redirect_url (/api/payments/{gateway}/checkout-page/{id})

Mobile->>Mobile: Open Embedded Native <WebView> Modal
Mobile->>Backend: GET /api/payments/{gateway}/checkout-page/{id}
Backend-->>Mobile: Render HTML Bridge (checkout.js / POST bridge)

Mobile->>Gateway: User completes Card / UPI / Netbanking inside WebView
Gateway-->>Backend: POST /api/payments/{id}/verify or POST /api/payments/payu/callback
Backend->>Backend: Verify SHA-512 / HMAC-SHA256 Signature & update DB status = SUCCESS
Backend-->>Mobile: 303 Redirect to /plans?status=success or JSON verify response

Mobile->>Mobile: Intercept callback URL in onNavigationStateChange
Mobile->>Mobile: Close Embedded <WebView> Modal
Mobile->>Backend: Poll GET /api/payments/{id}/status
Backend-->>Mobile: { status: "success" }
Mobile->>Mobile: Display Native Green "Payment Successful! 🎉" Modal
```

---

## 🔒 3. Cryptographic Hashing Specifications

### A. PayU SHA-512 Hash Calculation

```
Initiation Hash Formula:
SHA512(key|txnid|amount|productinfo|firstname|email|udf1|udf2|udf3|udf4|udf5||||||salt)

Reverse Response Hash Formula:
SHA512(salt|status||||||udf5|udf4|udf3|udf2|udf1|email|firstname|productinfo|amount|txnid|key)
```

### B. Razorpay HMAC-SHA256 Verification

```
Signature String Formula:
HMAC_SHA256(key_secret, razorpay_order_id + "|" + razorpay_payment_id)
```

---

## 💳 4. Official Sandbox Test Credentials

### 1. Razorpay Sandbox (`rzp_test_Tl51DrSokyN35Z`)

| Card Type | Card Number | Expiry | CVV | OTP | Result |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Visa (Success)** | `4111 1111 1111 1111` | `12/30` | `123` | `123456` | **SUCCESS** 🎉 |
| **Mastercard (Success)** | `5123 4567 8901 2345` | `12/30` | `123` | `123456` | **SUCCESS** 🎉 |
| **Rupay (Success)** | `5081 2345 6789 0123` | `12/30` | `123` | `123456` | **SUCCESS** 🎉 |
| **Failure Card** | `4000 0000 0002 0005` | `12/30` | `123` | N/A | **FAILED** ❌ |
| **UPI Success VPA** | `success@razorpay` | N/A | N/A | N/A | **SUCCESS** 🎉 |

### 2. PayU Sandbox (`ssq5aX`)

| Card Type | Card Number | Expiry | CVV | OTP | Result |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Visa (Success)** | `4012 0000 0000 0001` | `12/30` | `123` | `123456` | **SUCCESS** 🎉 |
| **Mastercard (Success)** | `5123 4567 8901 2346` | `12/30` | `123` | `123456` | **SUCCESS** 🎉 |
| **Failure Card** | `4000 0000 0002 0005` | `12/30` | `123` | N/A | **FAILED** ❌ |
| **UPI Success VPA** | `test@payu` | N/A | N/A | N/A | **SUCCESS** 🎉 |

---

## 🌐 5. Mobile API Base URL & Localtunnel Networking

In `mobile/src/api/api.js`:

1. **Expo Auto LAN IP Detection**:
   - Automatically extracts your computer's IP address from Metro (`Constants.expoConfig?.hostUri.split(':')[0]`).
   - Uses `http://<your-computer-ip>:8000` when on Wi-Fi / Hotspot.

2. **Localtunnel Fallback**:
   - Localtunnel URL fallback: `https://paisatracker-api-test.loca.lt` (or active tunnel URL).
   - Injects `Bypass-Tunnel-Reminder: true` headers into all Axios and WebView requests to bypass warning pages.

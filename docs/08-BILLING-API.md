# Billing API Reference

The billing module ties together the layered router → controller → service stack to expose checkout, subscription-gated features, and Stripe webhooks. This guide documents the HTTP contract so client teams can integrate without spelunking through controller logic.

## Quick Navigation

- [API Reference Index](./api/README.md)
- [Conventions](#conventions)
- [Endpoint Catalogue](#endpoint-catalogue)
- [Endpoint Details](#endpoint-details)
- [Flow Summary](#flow-summary)

## Conventions

- **Base path:** Authenticated routes mount at `/billing`. The Stripe webhook lives at `/billing/stripe` and is registered before JSON parsing to preserve the raw body.
- **Content type:** Client-initiated requests submit JSON payloads with `Content-Type: application/json`. Stripe signs webhook payloads as JSON and requires the raw body.
- **Authentication:** `/billing/create-checkout-session` and `/billing/pro-feature` run through `auth.middleware.ts`, so they need `Authorization: Bearer <access-token>` plus a live auth session.
- **CSRF:** Non-GET requests with an Authorization header must include the `_csrf` cookie and matching `X-CSRF-Token` header issued by `/auth/csrf-token`.
- **Validation:** `create-checkout-session` is wrapped in `validate.middleware.ts`. Zod failures surface as `400` with `code: VALIDATION_ERROR` and `message` prefixed by `Validation error:`.
- **Subscription guard:** `/billing/pro-feature` also passes through `subscription.middleware.ts`, which enforces an active `Plan.PRO` or `Plan.ENTERPRISE` subscription.
- **Stripe signing:** Webhook deliveries must include `Stripe-Signature`; missing or invalid signatures are rejected before touching business logic.

### Error Envelope

Operational `AppError`s flow through `error.middleware.ts` into:

```json
{
  "message": "Human readable explanation",
  "code": "ERROR_CODE"
}
```

Unhandled exceptions collapse to:

```json
{
  "message": "an unexpected error has occurred",
  "code": "UNEXPECTED_ERROR"
}
```

## Endpoint Catalogue

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/billing/stripe` | Stripe signature | Accept Stripe webhook events (raw body). |
| `POST` | `/billing/create-checkout-session` | Bearer + CSRF | Create a Stripe Checkout session for subscription upgrades. |
| `GET` | `/billing/pro-feature` | Bearer (Pro/Enterprise) | Sample endpoint gated behind paid plans. |

## Endpoint Details

### POST `/billing/stripe`

Receives webhook events from Stripe, verifies the signature, and dispatches handling to `billing.service.ts`. The controller expects the raw request body—Stripe will retry delivery on non-2xx responses.

- **Access:** Stripe-delivered webhooks only
- **Headers:** `Stripe-Signature: <signature>`, `Content-Type: application/json`
- **Body:** Raw JSON event envelope from Stripe

```http
POST /billing/stripe HTTP/1.1
Host: api.sonderix.dev
Content-Type: application/json
Stripe-Signature: t=1700000000,v1=3d8b...,v0=...

{ "id": "evt_1P1234567890", "type": "customer.subscription.updated", ... }
```

#### Success Response

- **Status:** `200 OK`
- **Body:**

```json
{
  "received": true
}
```

- **Side effects:** Delegates to `billing.service.processWebhookEvent`, which logs invoices, upserts subscriptions, and enforces status transitions.

#### Error Responses

| HTTP Status | Code | Message | When |
| --- | --- | --- | --- |
| `400` | `INVALID_WEBHOOK_SIGNATURE` | `Invalid webhook signature.` | Header missing or signature validation fails. |
| `500` | `UNEXPECTED_ERROR` | `an unexpected error has occurred` | Repository or Stripe SDK throws unexpectedly while processing the payload. |

---

### POST `/billing/create-checkout-session`

Creates a Stripe Checkout session for the selected plan, ensures the user exists, and prevents duplicate purchases where the account already has an active subscription on that plan. The response contains a redirect URL for the client.

- **Access:** Requires `authMiddleware`
- **Headers:** `Authorization: Bearer <access-token>`, `X-CSRF-Token: <token>`, `_csrf=<cookie>`, `Content-Type: application/json`

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `plan` | enum (`STARTER`, `PRO`, `ENTERPRISE`) | Yes | Only `PRO` and `ENTERPRISE` have configured Stripe price IDs; `STARTER` yields a `BAD_REQUEST`. Arrays are coerced to the first value. |

```http
POST /billing/create-checkout-session HTTP/1.1
Authorization: Bearer <jwt-access-token>
X-CSRF-Token: <csrf-token>
Cookie: _csrf=<csrf-cookie>
Content-Type: application/json

{
  "plan": "PRO"
}
```

#### Success Response

- **Status:** `200 OK`
- **Body:**

```json
{
  "url": "https://checkout.stripe.com/c/pay/cs_test_a1b2c3"
}
```

- **Side effects:** `billing.service.createCheckoutSession` creates or reuses the Stripe customer, persists the ID on the user, and builds a Checkout session linked to the requested plan.

#### Error Responses

| HTTP Status | Code | Message | When |
| --- | --- | --- | --- |
| `400` | `VALIDATION_ERROR` | `Validation error: ...` | Payload fails Zod validation (missing `plan` or invalid enum). |
| `400` | `BAD_REQUEST` | `The request is malformed or contains invalid data.` | Plan is valid enum value but lacks a configured Stripe price ID. |
| `401` | `UNAUTHORIZED` / `ACCESS_TOKEN_MISSING_BUT_REFRESH_PRESENT` | As defined in `auth.middleware.ts` | Authorization header absent or only refresh cookie present. |
| `401` | `INVALID_TOKEN` | `The authentication token is invalid.` | Access token fails signature/audience checks. |
| `401` | `TOKEN_EXPIRED` | `The authentication token has expired.` | JWT is past expiry. |
| `401` | `SESSION_NOT_FOUND` | `Session not found.` | Cached session id referenced by the JWT no longer exists. |
| `403` | `INVALID_CSRF_TOKEN` | `CSRF token is invalid.` | CSRF tuple missing or mismatched. |
| `404` | `USER_NOT_FOUND` | `User not found.` | Auth session references a user record that no longer exists. |
| `409` | `CONFLICT` | `You already have an active subscription.` | User already has an active subscription on the requested plan. |
| `500` | `UNEXPECTED_ERROR` | `an unexpected error has occurred` | Stripe API failure or persistence error (e.g., upserting customer/session). |

---

### GET `/billing/pro-feature`

Demonstrates gating a feature behind paid plans. The route is protected by both `authMiddleware` and `checkSubscription`, ensuring only active `Plan.PRO` or `Plan.ENTERPRISE` users gain access.

- **Access:** Requires `authMiddleware` and active subscription
- **Headers:** `Authorization: Bearer <access-token>`
- **Body:** Empty

```http
GET /billing/pro-feature HTTP/1.1
Authorization: Bearer <jwt-access-token>
```

#### Success Response

- **Status:** `200 OK`
- **Body:**

```json
{
  "message": "Welcome! You have access to this exclusive Pro feature."
}
```

- **Side effects:** None—this route is illustrative but exercises the subscription middleware.

#### Error Responses

| HTTP Status | Code | Message | When |
| --- | --- | --- | --- |
| `401` | `UNAUTHORIZED` / `ACCESS_TOKEN_MISSING_BUT_REFRESH_PRESENT` | As defined in `auth.middleware.ts` | Missing Authorization header or relying solely on refresh cookie. |
| `401` | `INVALID_TOKEN` | `The authentication token is invalid.` | JWT verification fails. |
| `401` | `TOKEN_EXPIRED` | `The authentication token has expired.` | JWT expired. |
| `401` | `SESSION_NOT_FOUND` | `Session not found.` | Cached session for the token is missing. |
| `403` | `FORBIDDEN` | `Access to this resource is forbidden.` | Middleware could not determine `req.user.userId`. |
| `403` | `INSUFFICIENT_SUBSCRIPTION` | `Your subscription plan does not include this feature.` | User lacks a subscription or is on `Plan.STARTER`. |
| `403` | `SUBSCRIPTION_EXPIRED` | `Your subscription has expired.` | Subscription exists but `status !== ACTIVE`. |
| `500` | `UNEXPECTED_ERROR` | `an unexpected error has occurred` | Repository lookup or cache layer fails. |

---

## Flow Summary

1. **Initiate upgrade:** Call `POST /billing/create-checkout-session` with the desired plan to obtain the Stripe Checkout URL, then redirect the customer.
2. **Process webhooks:** Stripe posts back to `POST /billing/stripe` as the subscription lifecycle evolves; the service upserts subscription rows accordingly.
3. **Gate features:** Protected routes (e.g., `GET /billing/pro-feature`) use `subscription.middleware.ts` to ensure only active paid plans enter premium surfaces.

Refer to `tests/integration/billing.test.ts` when extending this module to keep behavior aligned with the documented contract.

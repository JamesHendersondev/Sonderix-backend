# Account API Reference

The account module implements the self-service password recovery flow that pairs `/forgot-password` and `/reset-password`. It adheres to the standard router → controller → service layering shared across Sonderix, so this document focuses purely on the HTTP contract.

## Quick Navigation

- [API Reference Index](./api/README.md)
- [Conventions](#conventions)
- [Endpoint Catalogue](#endpoint-catalogue)
- [Endpoint Details](#endpoint-details)

## Conventions

- **Base path:** Mounted at `/`; the public routes resolve to `/forgot-password` and `/reset-password`.
- **Content type:** All request bodies are JSON (`Content-Type: application/json`).
- **Authentication:** No authentication required—tokens delivered via email provide proof of ownership.
- **Validation:** Payloads pass through `validate.middleware.ts`. Validation failures raise a `400` with `code: VALIDATION_ERROR` and a message prefixed by `Validation error:`.
- **CSRF:** These routes are exempt from CSRF checks because they lack an `Authorization` header (per `csrf.middleware.ts`).

### Error Envelope

Operational errors bubble through `error.middleware.ts` and resolve to:

```json
{
  "message": "Human-friendly text",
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
| `POST` | `/forgot-password` | Public | Queue a password reset email. |
| `POST` | `/reset-password` | Public | Exchange a reset token for a new password. |

## Endpoint Details

### POST `/forgot-password`

Queues a password-reset email using the BullMQ-backed `send-password-reset-email` job. The observable response stays uniform regardless of account existence to prevent enumeration.

- **Headers:** `Content-Type: application/json`

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `email` | string | Yes | Arrays collapse to a single value; must be a valid RFC email address. |

```http
POST /forgot-password HTTP/1.1
Content-Type: application/json

{
  "email": "avery@example.com"
}
```

#### Success Response

- **Status:** `200 OK`
- **Body:**

```json
{
  "code": "PASSWORD_RESET_SENT",
  "message": "If an account with that email exists, a password reset link has been sent."
}
```

- **Side effects:** `account.service.ts` hashes a verification token, persists it through `users.repository.ts`, then enqueues `send-password-reset-email`. When the user does not exist, the service throws an operational `AppError` with the same envelope, keeping behavior indistinguishable.

#### Error Responses

| HTTP Status | Code | Message | When |
| --- | --- | --- | --- |
| `400` | `VALIDATION_ERROR` | `Validation error: Invalid email address` (or similar) | Payload fails Zod validation. |
| `500` | `UNEXPECTED_ERROR` | `an unexpected error has occurred` | Downstream persistence or queue failure. |

---

### POST `/reset-password`

Consumes the emailed verification token, rotates credentials, and revokes every active session so old refresh tokens cannot be reused.

- **Headers:** `Content-Type: application/json`

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `token` | string | Yes | Raw token transmitted via email; coerced to a string before validation. |
| `password` | string | Yes | ≥12 characters and must contain characters from at least three categories (lowercase, uppercase, digits, special symbols). |

```http
POST /reset-password HTTP/1.1
Content-Type: application/json

{
  "token": "ab12cd34ef56",
  "password": "Sonderix!2025"
}
```

#### Success Response

- **Status:** `200 OK`
- **Body:**

```json
{
  "message": "Your password has been reset successfully. Please log in again."
}
```

- **Set-Cookie:** Clears the refresh cookie named by `env.COOKIE_REFRESH_NAME` via `Max-Age=-1`.
- **Side effects:** `account.service.ts` verifies the token (`users.repository.ts`), hashes the new password, updates the user, and calls `deleteAllUserSession` to purge sessions and cached entries.

#### Error Responses

| HTTP Status | Code | Message | When |
| --- | --- | --- | --- |
| `400` | `VALIDATION_ERROR` | `Validation error: ...` | Token or password fails schema validation. |
| `401` | `INVALID_VERIFICATION_TOKEN` | `The verification token is invalid, expired, or has already been used.` | Token was not found in persistence. |
| `401` | `VERIFICATION_TOKEN_EXPIRED` | `The verification token has expired.` | Token exists but is stale. |
| `500` | `UNEXPECTED_ERROR` | `an unexpected error has occurred` | Hashing, persistence, or session cleanup failure. |

---

Use this reference with `tests/e2e/account.flow.test.ts` to validate client implementations against expected flows and error codes.

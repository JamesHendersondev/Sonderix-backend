# Auth API Reference

The Sonderix authentication module exposes a layered flow (router → controller → service) that handles registration, email verification, login, two-factor authentication (2FA), session rotation, CSRF issuance, and logout. This document captures the full HTTP surface so client implementations can integrate without reverse-engineering controller logic.

## Quick Navigation

- [API Reference Index](./api/README.md)
- [Conventions](#conventions)
- [Endpoint Catalogue](#endpoint-catalogue)
- [Endpoint Details](#endpoint-details)
- [Flow Summary](#flow-summary)

## Conventions

- **Base path:** `/auth`
- **Content type:** All request bodies are JSON with `Content-Type: application/json`.
- **Authentication:** Routes guarded in `auth.routes.ts` with `authMiddleware` require a bearer access token in `Authorization: Bearer <access-token>` plus an active session in the cache layer.
- **Refresh cookies:** Long-lived sessions use the HTTP-only cookie named by `COOKIE_REFRESH_NAME`. Controllers set or clear this cookie when rotating tokens, completing 2FA, or logging out.
- **Validation:** Every public payload passes through `validate.middleware`. Failed validation produces a `400` response with `code: VALIDATION_ERROR` and a message prefixed with `Validation error:`.

### Error Envelope

Operational errors are normalized by `error.middleware.ts` into the shape:

```json
{
  "message": "User friendly text",
  "code": "ERROR_CODE"
}
```

Unexpected exceptions surface as:

```json
{
  "message": "an unexpected error has occurred",
  "code": "UNEXPECTED_ERROR"
}
```

The only deviation is the in-controller `400 Token not found` response for `/auth/verify-email`, which omits the `code` property by design.

## Endpoint Catalogue

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/auth/register` | Public | Create a new user and enqueue an email verification. |
| `GET` | `/auth/verify-email` | Public | Consume an email verification token. |
| `POST` | `/auth/login` | Public | Exchange credentials for an access token (and optionally a 2FA challenge). |
| `POST` | `/auth/verify-2fa` | Public | Complete 2FA using the temporary challenge token. |
| `POST` | `/auth/resend-verification` | Public | Issue a fresh email verification token. |
| `POST` | `/auth/refresh` | Refresh cookie | Rotate the refresh token and issue a new access token. |
| `GET` | `/auth/csrf-token` | Bearer access token | Mint a CSRF token using the double-submit cookie pattern. |
| `POST` | `/auth/logout` | Bearer access token | Invalidate the active session and clear the refresh cookie. |

## Endpoint Details

### POST `/auth/register`

Registers a new account and queues a verification email through BullMQ.

- **Access:** Public
- **Headers:** `Content-Type: application/json`

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | string | Optional | Minimum 2 characters. Arrays are coerced to the first element. |
| `email` | string | Yes | Must be a valid email address. |
| `password` | string | Yes | Minimum 12 characters and must include at least three of: lowercase, uppercase, digits, special characters. |

```http
POST /auth/register HTTP/1.1
Content-Type: application/json

{
  "name": "Avery Sonder",
  "email": "avery@example.com",
  "password": "Sonderix!2025"
}
```

#### Success Response

- **Status:** `201 Created`
- **Body:**

```json
{
  "message": "User registered successfully",
  "data": {
    "email": "avery@example.com",
    "name": "Avery Sonder",
    "role": "MEMBER",
    "isemailVerified": false
  }
}
```

> Newly created accounts default to the Prisma `Role.MEMBER` value. Promote users to `ADMIN` via the admin tooling when elevated privileges are required.

#### Error Responses

| HTTP Status | Code | Message | When |
| --- | --- | --- | --- |
| `400` | `VALIDATION_ERROR` | `Validation error: …` | Payload fails Zod validation (missing or malformed fields). |
| `409` | `USER_ALREADY_EXISTS` | `A user with this identifier already exists.` | Email is already registered. |
| `500` | `UNEXPECTED_ERROR` | `an unexpected error has occurred` | Unhandled exception while hashing, persisting, or enqueueing email. |

---

### GET `/auth/verify-email`

Finalizes email ownership by consuming a verification token.

- **Access:** Public
- **Query string:** `token` (string, required)

```http
GET /auth/verify-email?token=ab12cd34 HTTP/1.1
```

#### Success Response

- **Status:** `200 OK`
- **Body:**

```json
{
  "message": "User verified successfully"
}
```

#### Error Responses

| HTTP Status | Code | Message | When |
| --- | --- | --- | --- |
| `400` | — | `Token not found` | `token` query parameter is missing. |
| `401` | `INVALID_VERIFICATION_TOKEN` | `The verification token is invalid, expired, or has already been used.` | Token not found in persistence. |
| `401` | `VERIFICATION_TOKEN_EXPIRED` | `The verification token has expired.` | Token exists but is past its expiry. |
| `500` | `UNEXPECTED_ERROR` | `an unexpected error has occurred` | Repository or persistence failure. |

---

### POST `/auth/login`

Validates email and password, returning either an access token or a temporary challenge for 2FA-enabled accounts. Successful non-2FA logins set the refresh cookie (`Set-Cookie: <COOKIE_REFRESH_NAME>=…; HttpOnly; ...`).

- **Access:** Public
- **Headers:** `Content-Type: application/json`

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `email` | string | Yes | Must be a valid email address. |
| `password` | string | Yes | Minimum 1 character. |

```http
POST /auth/login HTTP/1.1
Content-Type: application/json

{
  "email": "avery@example.com",
  "password": "Sonderix!2025"
}
```

#### Success Responses

`200 OK` without 2FA:

```json
{
  "message": "User Login Successfully",
  "data": {
    "tfaRequired": false,
    "accessToken": "<jwt-access-token>"
  }
}
```

`200 OK` when 2FA is required (the response intentionally duplicates the challenge token in both fields):

```json
{
  "message": "Password verified. Please complete the second factor",
  "data": {
    "tfaRequired": true,
    "accessToken": "<temporary-challenge-token>",
    "challengeToken": "<temporary-challenge-token>"
  }
}
```

#### Error Responses

| HTTP Status | Code | Message | When |
| --- | --- | --- | --- |
| `400` | `VALIDATION_ERROR` | `Validation error: …` | Missing or malformed credentials. |
| `404` | `USER_NOT_FOUND` | `User not found.` | Email does not match any account. |
| `403` | `EMAIL_NOT_VERIFIED` | `Email verification is required.` | Account exists but `emailVerified` is unset. |
| `401` | `INVALID_PASSWORD` | `The password provided is incorrect.` | Password mismatch. |
| `500` | `UNEXPECTED_ERROR` | `an unexpected error has occurred` | Any other failure (token signing, session persistence). |

---

### POST `/auth/verify-2fa`

Completes the 2FA challenge. On success, it issues a standard access token and rotates the refresh cookie.

- **Access:** Public (requires the temporary challenge token)
- **Headers:** `Content-Type: application/json`

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `challengeToken` | string | Yes | Temporary token returned by `/auth/login` when `tfaRequired` is true. |
| `tfaCode` | string | Yes | Exactly 6 numeric digits. Arrays are coerced to the first element. |

```http
POST /auth/verify-2fa HTTP/1.1
Content-Type: application/json

{
  "challengeToken": "<temporary-challenge-token>",
  "tfaCode": "123456"
}
```

#### Success Response

- **Status:** `200 OK`
- **Body:**

```json
{
  "message": "Two-factor authentication successful. Login complete.",
  "accessToken": "<jwt-access-token>"
}
```

#### Error Responses

| HTTP Status | Code | Message | When |
| --- | --- | --- | --- |
| `400` | `VALIDATION_ERROR` | `Validation error: …` | Payload fails schema validation. |
| `401` | `INVALID_TOKEN` | `The authentication token is invalid.` | `challengeToken` is malformed or not a temporary token. |
| `401` | `SESSION_NOT_FOUND` | `Session not found.` | Session referenced by the challenge no longer exists. |
| `404` | `AUTHENTICATOR_NOT_FOUND` | `No authenticator found for this user.` | User has no enrolled TOTP device. |
| `401` | `INVALID_OTP` | `The one-time password is invalid or expired.` | Provided code fails TOTP verification. |
| `500` | `UNEXPECTED_ERROR` | `an unexpected error has occurred` | Any unexpected service failure (encryption, persistence). |

---

### POST `/auth/resend-verification`

Issues a new email verification token and re-enqueues the notification.

- **Access:** Public
- **Headers:** `Content-Type: application/json`

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `email` | string | Yes | Must be a valid email address. |

```http
POST /auth/resend-verification HTTP/1.1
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
  "message": "A new verification email has been sent."
}
```

#### Error Responses

| HTTP Status | Code | Message | When |
| --- | --- | --- | --- |
| `400` | `VALIDATION_ERROR` | `Validation error: …` | Invalid email payload. |
| `404` | `USER_NOT_FOUND` | `User not found.` | Email is not registered. |
| `409` | `EMAIL_ALREADY_VERIFIED` | `Email has already been verified.` | Account is already confirmed. |
| `500` | `UNEXPECTED_ERROR` | `an unexpected error has occurred` | Failure creating or persisting a new token. |

---

### POST `/auth/refresh`

Refreshes the session when the HTTP-only cookie is presented. The controller issues a new access token, rotates the refresh cookie, and records the prior refresh token hash so concurrent requests can continue to resolve. Because the previous refresh token remains usable until its session TTL expires, treat any leaked token as compromised and revoke the user’s sessions via `/auth/logout`.

- **Access:** Requires valid refresh cookie (`COOKIE_REFRESH_NAME`)
- **Headers:** None required beyond the cookie
- **Body:** Empty

```http
POST /auth/refresh HTTP/1.1
Cookie: <COOKIE_REFRESH_NAME>=<existing-refresh-token>
```

#### Success Response

- **Status:** `200 OK`
- **Body:**

```json
{
  "message": "Session refreshed successfully. New access token issued.",
  "accessToken": "<jwt-access-token>"
}
```

- **Set-Cookie:** A fresh refresh token replaces the previous cookie.

#### Error Responses

| HTTP Status | Code | Message | When |
| --- | --- | --- | --- |
| `401` | `REFRESH_TOKEN_NOT_FOUND` | `Refresh token not found or does not match any session.` | Cookie missing, malformed, or revoked. |
| `401` | `SESSION_NOT_FOUND` | `Session not found.` | Hashed token does not map to a persisted session. |
| `401` | `REFRESH_TOKEN_EXPIRED` | `Refresh token has expired.` | Session expired based on idle or absolute TTL. |
| `500` | `UNEXPECTED_ERROR` | `an unexpected error has occurred` | Failures during rotation or persistence. |

---

### GET `/auth/csrf-token`

Generates a CSRF token and sets the `_csrf` cookie as part of the double-submit defense. The token must be echoed in the `X-CSRF-Token` header on state-changing requests that include an Authorization header.

- **Access:** Requires `authMiddleware`
- **Headers:** `Authorization: Bearer <access-token>`

```http
GET /auth/csrf-token HTTP/1.1
Authorization: Bearer <jwt-access-token>
```

#### Success Response

- **Status:** `200 OK`
- **Body:**

```json
{
  "csrfToken": "<csrf-token>"
}
```

- **Set-Cookie:** `_csrf=<token>; HttpOnly; SameSite=<configured>; Path=/`

#### Error Responses

| HTTP Status | Code | Message | When |
| --- | --- | --- | --- |
| `401` | `UNAUTHORIZED` | `Authentication is required to access this resource.` | Neither access token nor refresh cookie provided. |
| `401` | `ACCESS_TOKEN_MISSING_BUT_REFRESH_PRESENT` | `Access token is missing. A refresh token is present, please refresh your session.` | Refresh cookie present but bearer token missing. |
| `401` | `SESSION_NOT_FOUND` | `Session not found.` | Access token references a session that is no longer cached. |
| `500` | `UNEXPECTED_ERROR` | `an unexpected error has occurred` | `req.csrfToken()` unavailable or other unexpected failure. |

---

### POST `/auth/logout`

Terminates the active session by deleting it, clearing the cache entry, and expiring the refresh cookie.

- **Access:** Requires `authMiddleware`
- **Headers:** `Authorization: Bearer <access-token>`

```http
POST /auth/logout HTTP/1.1
Authorization: Bearer <jwt-access-token>
Cookie: <COOKIE_REFRESH_NAME>=<refresh-token>
```

#### Success Response

- **Status:** `200 OK`
- **Body:**

```json
{
  "message": "user logout Successfully."
}
```

- **Set-Cookie:** `<COOKIE_REFRESH_NAME>=; Max-Age=0; HttpOnly; SameSite=<configured>; Path=<COOKIE_REFRESH_PATH>`

#### Error Responses

| HTTP Status | Code | Message | When |
| --- | --- | --- | --- |
| `401` | `UNAUTHORIZED` | `Authentication is required to access this resource.` | No bearer token or refresh cookie supplied. |
| `401` | `ACCESS_TOKEN_MISSING_BUT_REFRESH_PRESENT` | `Access token is missing. A refresh token is present, please refresh your session.` | Cookie provided without Authorization header. |
| `401` | `SESSION_NOT_FOUND` | `Session not found.` | Session already invalidated. |
| `500` | `UNEXPECTED_ERROR` | `an unexpected error has occurred` | Failures while deleting the session or clearing cache. |

---

## Flow Summary

1. **Register → Verify Email:** `/auth/register` enqueues the verification email. `/auth/verify-email` must be called before login; otherwise `/auth/login` returns `EMAIL_NOT_VERIFIED`.
2. **Credential Login:** `/auth/login` either grants immediate access (and sets the refresh cookie) or hands out a temporary challenge token.
3. **2FA Completion:** `/auth/verify-2fa` exchanges the challenge for a standard access token and refresh cookie.
4. **Session Rotation:** `/auth/refresh` must be used whenever the client receives `ACCESS_TOKEN_MISSING_BUT_REFRESH_PRESENT` or when the access token expires.
5. **CSRF Defense:** Clients logged in with cookies should fetch `/auth/csrf-token` and echo the token in `X-CSRF-Token` for all non-idempotent requests.
6. **Logout:** `/auth/logout` invalidates the session on demand; subsequent refresh attempts will yield `SESSION_NOT_FOUND`.

Use this reference alongside integration tests (`tests/integration/auth.test.ts`) to validate new client behavior against the expected responses and error codes.

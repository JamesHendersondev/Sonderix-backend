# API Error Reference

This document catalogs all standard error codes returned by the Sonderix API.
All API errors follow the **[RFC 7807](https://tools.ietf.org/html/rfc7807)** problem details pattern (mostly), returning a JSON object with a stable `code` and a human-readable `message`.

## Error Response Format

```json
{
  "code": "E-AUTH.INVALID_TOKEN",
  "message": "The authentication token is invalid.",
  "statusCode": 401
}
```

---

## 🛡️ Authentication Errors (`E-AUTH.*`)

These errors occur during login, registration, or session validation.

| Code                         | Status | Description                                                 | Client Action                                           |
| :--------------------------- | :----: | :---------------------------------------------------------- | :------------------------------------------------------ |
| `INVALID_TOKEN`              |  401   | The JWT Access Token is malformed or invalid signature.     | Redirect to Login.                                      |
| `TOKEN_EXPIRED`              |  401   | The Access Token has expired.                               | Attempt to refresh the session using the Refresh Token. |
| `REFRESH_TOKEN_NOT_FOUND`    |  401   | No refresh token cookie found.                              | Redirect to Login.                                      |
| `REFRESH_TOKEN_EXPIRED`      |  401   | The refresh token has expired (session timeout).            | Redirect to Login.                                      |
| `SESSION_NOT_FOUND`          |  401   | The session ID in the token does not exist in DB (revoked). | Redirect to Login.                                      |
| `INVALID_PASSWORD`           |  401   | Credentials incorrect.                                      | Show "Invalid email or password" error.                 |
| `EMAIL_NOT_VERIFIED`         |  403   | Account exists but email is not verified.                   | Show "Verify Email" screen.                             |
| `LOGIN_TFA_REQUIRED`         |  200   | Credentials valid, but 2FA is enabled.                      | Show 2FA input screen.                                  |
| `FULL_VERIFICATION_REQUIRED` |  423   | Account locked due to suspicious activity.                  | Show "Account Locked" screen.                           |
| `TEMPORARY_LOCK`             |  423   | Too many failed attempts.                                   | Show countdown timer (10 mins).                         |

## 👤 User Management Errors (`E-USER.*`)

Errors related to user profiles and account data.

| Code                    | Status | Description                           | Client Action                      |
| :---------------------- | :----: | :------------------------------------ | :--------------------------------- |
| `USER_NOT_FOUND`        |  404   | The requested user ID does not exist. | Show 404 page.                     |
| `USER_ALREADY_EXISTS`   |  409   | Registration email is already taken.  | Show "Email already in use" error. |
| `AVATAR_FILE_TOO_LARGE` |  413   | Uploaded avatar exceeds 5MB.          | Show "File too large" error.       |
| `INVALID_IMAGE_FORMAT`  |  400   | Upload is not PNG/JPG.                | Show "Invalid format" error.       |

## 💳 Billing Errors (`E-BILLING.*`)

Errors related to Stripe subscriptions.

| Code                        | Status | Description                                        | Client Action                   |
| :-------------------------- | :----: | :------------------------------------------------- | :------------------------------ |
| `INSUFFICIENT_SUBSCRIPTION` |  403   | User is on Free plan trying to access Pro feature. | Show "Upgrade Plan" modal.      |
| `SUBSCRIPTION_EXPIRED`      |  403   | Subscription is Past Due or Canceled.              | Redirect to Billing Settings.   |
| `CHECKOUT_SESSION_FAILED`   |  500   | Stripe API failure.                                | Show generic "Try again" error. |

## 🌐 General & Validation Errors (`E-GENERAL.*`, `E-VALIDATION.*`)

| Code                    | Status | Description                                | Client Action                  |
| :---------------------- | :----: | :----------------------------------------- | :----------------------------- |
| `VALIDATION_ERROR`      |  400   | Zod schema validation failed (body/query). | Highlight invalid form fields. |
| `INVALID_CSRF_TOKEN`    |  403   | CSRF token missing or mismatch.            | Refresh page to get new token. |
| `RATE_LIMIT_EXCEEDED`   |  429   | Too many requests.                         | Show "Slow down" message.      |
| `INTERNAL_SERVER_ERROR` |  500   | Unhandled exception on server.             | Show "Something went wrong".   |

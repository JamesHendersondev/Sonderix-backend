# Authentication Lifecycle

Sonderix uses a hardened, stateless authentication flow designed for security and scalability.

## 1. Token Strategy

We use a **Hybrid Token Strategy**:

- **Access Token (JWT):**
  - **Storage:** In-Memory / Authorization Header (`Bearer ...`).
  - **Lifespan:** Short (10 minutes).
  - **Validation:** Stateless (CPU only).
- **Refresh Token (Opaque):**
  - **Storage:** `HttpOnly`, `Secure`, `SameSite=Lax` Cookie.
  - **Lifespan:** Long (30 days).
  - **Validation:** Stateful (Database lookup).

## 2. The Refresh Rotation Flow

To prevent token theft, we use **Refresh Token Rotation**:

1.  Client makes request to `POST /auth/refresh` with the cookie.
2.  Server verifies the old refresh token hash against the DB.
3.  **Security Check:** If the token was _already used_ (replay attack), the server **invalidates the entire token family** (logs the user out of all devices).
4.  If valid, Server issues a **new** Access Token and a **new** Refresh Token cookie.
5.  The old token is marked as "consumed" but kept for a short grace period to handle concurrent requests.

## 3. CSRF Protection

Because we use cookies for the Refresh Token, we must defend against CSRF on the `/auth/refresh` endpoint.

We use the **Double-Submit Cookie Pattern**:

1.  Server sets a `_csrf` cookie (random value).
2.  Client reads this cookie and sends it in a header `X-CSRF-Token`.
3.  Middleware verifies the header matches the cookie.

_Note: Standard API endpoints (`/users/me`) use the Bearer token, which is immune to CSRF, so this protection is primarily for the auth endpoints._

---

[⬅️ Back to Explanation Index](./README.md)

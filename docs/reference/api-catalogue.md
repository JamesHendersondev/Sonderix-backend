# API Route Catalogue

## ⚠️ Source of Truth

We use **Code-First OpenAPI (Swagger)**.
We do **not** manually document request bodies or response schemas in Markdown files, as they inevitably become outdated.

**To see the full details (Required fields, Data types, Example responses):**

1.  Run the server: `npm run dev`
2.  Visit: **[http://localhost:8000/api-docs](http://localhost:8000/api-docs)**

---

## Route Index

Below is a high-level summary of available endpoints.

### Authentication (`/auth`)

- `POST /register` - Create account.
- `POST /login` - Authenticate (Returns Access Token + Refresh Cookie).
- `POST /refresh` - Rotate tokens.
- `POST /logout` - Clear session.
- `GET /verify-email` - Confirm email via token.
- `POST /verify-email` - Confirm email via TOTP (Locked Account).
- `POST /verify-2fa` - Submit TOTP code.
- `POST /verify-recovery-code` - Login with backup code.
- `POST /resend-verification` - Resend email.
- `POST /magic-login` - Request passwordless link.
- `POST /verify-magic-token` - Login via magic link.
- `GET /csrf-token` - Get CSRF token.
- `GET /sessions` - List active sessions.
- `DELETE /sessions/:sessionId` - Revoke session.
- `POST /sessions/others` - Revoke all other sessions.
- `GET /google` - OAuth Start.
- `GET /google/callback` - OAuth Callback.
- `GET /.well-known/jwks.json` - Public Keys.

### Users (`/users`)

- `GET /me` - Get own profile.
- `PATCH /me` - Update own profile.
- `PATCH /me/password` - Change password.
- `POST /me/email` - Initiate email change.
- `POST /me/avatar-upload-url` - Get S3/Cloudinary signed URL.
- `POST /me/avatar` - Confirm avatar upload.

### Account (`/account`)

- `POST /forgot-password` - Request reset link.
- `POST /reset-password` - Complete reset.

### Two-Factor Auth (`/tfa`)

- `POST /setup` - Generate QR code.
- `POST /enable` - Verify TOTP and activate.
- `POST /disable` - Turn off 2FA.

### Billing (`/billing`)

- `POST /create-checkout-session` - Get Stripe URL.
- `POST /stripe` - Webhook handler (Stripe calls this).
- `GET /pro-feature` - Example gated route.

### Admin (`/admin`)

- `GET /users` - List all users (Pagination, Search, Filter).
- `GET /users/:userId` - Get user details.
- `PATCH /users/:userId` - Update user role/status.
- `DELETE /users/:userId` - Ban/Delete user.
- `POST /users/:userId/unlock` - Unlock account.
- `POST /users/:userId/force-verify` - Manual verification.

### Health (`/`)

- `GET /healthz` - Liveness.
- `GET /readyz` - Readiness.

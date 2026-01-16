# Environment Variables Reference

This document details all environment variables required to run the Sonderix Backend. These values are validated at startup by `src/config/env.ts`.

> **⚠️ Security Warning:** Never commit `.env` files to version control. Use `.env.example` as a template.

## Application Core

| Variable                    | Required | Default                 | Description                                                            |
| :-------------------------- | :------: | :---------------------- | :--------------------------------------------------------------------- |
| `NODE_ENV`                  |   Yes    | -                       | Runtime mode: `development`, `production`, or `test`.                  |
| `PORT`                      |    No    | `3000`                  | The HTTP port the server listens on.                                   |
| `LOG_LEVEL`                 |    No    | `info`                  | Logging verbosity: `trace`, `debug`, `info`, `warn`, `error`, `fatal`. |
| `LOG_ERRORS`                |    No    | `false`                 | If `true`, logs detailed error stacks to console/stdout.               |
| `GRACEFUL_SHUTDOWN_TIMEOUT` |    No    | `15000`                 | Time (ms) to wait for connections to close before force quitting.      |
| `FRONTEND_URL`              |   Yes    | -                       | Base URL of the frontend application (for CORS and email links).       |
| `CORS_ORIGIN`               |    No    | `http://localhost:3000` | Allowed Origin for Cross-Origin Resource Sharing.                      |
| `DEFAULT_BASE_PATH`         |    No    | `/api/v1`               | API version prefix.                                                    |
| `REQUEST_TIMEOUT_MS`        |    No    | `20000`                 | Global request timeout in milliseconds.                                |

## Infrastructure & Data

| Variable         | Required | Description                                                                      |
| :--------------- | :------: | :------------------------------------------------------------------------------- |
| `DATABASE_URL`   |   Yes    | PostgreSQL connection string (e.g., `postgresql://user:pass@localhost:5432/db`). |
| `REDIS_URL`      |   Yes    | Redis connection string (e.g., `redis://localhost:6379`).                        |
| `ENCRYPTION_KEY` |   Yes    | **Critical.** 64-character hex string used for encrypting TFA secrets in the DB. |
| `ADMIN_EMAIL`    |   Yes    | Email address for the initial super-admin account (used in seeding).             |
| `ADMIN_PASSWORD` |   Yes    | Password for the initial super-admin account (min 12 chars).                     |

## Authentication & Security

| Variable                     | Required | Default         | Description                                                        |
| :--------------------------- | :------: | :-------------- | :----------------------------------------------------------------- |
| `AUTH_ISSUER`                |   Yes    | -               | JWT `iss` claim (e.g., `sonderix-backend`).                        |
| `AUTH_AUDIENCE`              |   Yes    | -               | JWT `aud` claim (e.g., `sonderix-frontend`).                       |
| `JWT_ALG`                    |    No    | `RS256`         | Signing algorithm: `RS256`, `RS384`, `RS512`.                      |
| `JWT_KID`                    |   Yes    | -               | Key ID for JWKS rotation support.                                  |
| `JWT_PRIVATE_KEY_PEM_BASE64` |   Yes    | -               | Base64 encoded RSA Private Key.                                    |
| `JWT_PUBLIC_KEY_PEM_BASE64`  |   Yes    | -               | Base64 encoded RSA Public Key.                                     |
| `ACCESS_TOKEN_TTL`           |    No    | `600`           | Access token lifetime in seconds (10 mins).                        |
| `REFRESH_TOKEN_ABSOLUTE_TTL` |    No    | `2592000`       | Max lifetime of a session in seconds (30 days).                    |
| `REFRESH_TOKEN_IDLE_TTL`     |    No    | `1209600`       | Idle lifetime of a session in seconds (14 days).                   |
| `REFRESH_TOKEN_PEPPER`       |   Yes    | -               | **Critical.** 32+ char string used to HMAC refresh tokens.         |
| `COOKIE_REFRESH_NAME`        |    No    | `refresh_token` | Name of the HTTP-only refresh cookie.                              |
| `COOKIE_REFRESH_PATH`        |   Yes    | -               | Path scope for the refresh cookie (e.g., `/api/v1/auth/refresh`).  |
| `COOKIE_DOMAIN`              |   Yes    | -               | Domain for setting cookies (e.g., `localhost` or `.sonderix.com`). |
| `COOKIE_SECURE`              |    No    | `true`          | If `true`, cookies are marked Secure (HTTPS only).                 |
| `COOKIE_SAMESITE`            |    No    | `lax`           | SameSite policy: `strict`, `lax`, `none`.                          |
| `USER_MAX_LOGIN_COUNT`       |    No    | `5`             | Max failed login attempts before temporary lock.                   |

## Rate Limiting (Points)

| Variable                 | Default | Description                                                  |
| :----------------------- | :------ | :----------------------------------------------------------- |
| `GLOBAL_POINT`           | `1000`  | Max requests per 15m for general traffic.                    |
| `AUTH_POINT`             | `10`    | Max requests per 15m for login/register endpoints.           |
| `IDENTITY_POINT`         | `100`   | Max requests per 15m for user profile endpoints.             |
| `SENSITIVE_POINT`        | `5`     | Max requests per 15m for high-risk actions (password reset). |
| `SENSITIVE_ACTION_POINT` | `5`     | Additional limiter for sensitive actions.                    |

## External Services

### Stripe (Billing)

| Variable                          | Required | Description                           |
| :-------------------------------- | :------: | :------------------------------------ |
| `STRIPE_SECRET_KEY`               |   Yes    | API Secret Key (`sk_...`).            |
| `STRIPE_WEBHOOK_SECRET`           |   Yes    | Webhook signing secret (`whsec_...`). |
| `STRIPE_PRODUCT_ID`               |   Yes    | Main Product ID in Stripe.            |
| `STRIPE_PRO_PLAN_PRICE_ID`        |   Yes    | Price ID for Pro Plan.                |
| `STRIPE_ENTERPRISE_PLAN_PRICE_ID` |   Yes    | Price ID for Enterprise Plan.         |

### Cloudinary (Uploads)

| Variable                | Required | Description |
| :---------------------- | :------: | :---------- |
| `CLOUDINARY_CLOUD_NAME` |   Yes    | Cloud name. |
| `CLOUDINARY_API_KEY`    |   Yes    | API Key.    |
| `CLOUDINARY_API_SECRET` |   Yes    | API Secret. |

### Google OAuth

| Variable               | Required | Description                                    |
| :--------------------- | :------: | :--------------------------------------------- |
| `GOOGLE_CLIENT_ID`     |   Yes    | OAuth Client ID.                               |
| `GOOGLE_CLIENT_SECRET` |   Yes    | OAuth Client Secret.                           |
| `GOOGLE_CALLBACK_URL`  |   Yes    | Full callback URL (must match Google Console). |

### SMTP (Email)

| Variable      | Required | Description                                    |
| :------------ | :------: | :--------------------------------------------- | ------------ |
| `SMTP_HOST`   |   Yes    | Hostname (e.g., `smtp.resend.com`).            |
| `SMTP_PORT`   |   Yes    | Port (usually `587` or `465`).                 |
| `SMTP_USER`   |   Yes    | SMTP Username.                                 |
| `SMTP_PASS`   |   Yes    | SMTP Password.                                 |
| `SMTP_FROM`   |   Yes    | Sender address (e.g., `noreply@sonderix.com`). |
| `SMTP_SECURE` |    No    | `true`                                         | Use TLS/SSL. |

#### SMTP Fallback (Optional)

| Variable               | Default | Description                 |
| :--------------------- | :------ | :-------------------------- |
| `SMTP_FALLBACK_HOST`   | -       | Secondary SMTP Hostname.    |
| `SMTP_FALLBACK_PORT`   | -       | Secondary SMTP Port.        |
| `SMTP_FALLBACK_USER`   | -       | Secondary SMTP Username.    |
| `SMTP_FALLBACK_PASS`   | -       | Secondary SMTP Password.    |
| `SMTP_FALLBACK_SECURE` | -       | Secondary SMTP TLS setting. |

## Observability (OpenTelemetry)

| Variable                      | Default                           | Description                                          |
| :---------------------------- | :-------------------------------- | :--------------------------------------------------- |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | `http://localhost:4318/v1/traces` | OTLP collector endpoint.                             |
| `OTEL_EXPORTER_OTLP_HEADERS`  | -                                 | Optional headers for the collector (e.g., API keys). |

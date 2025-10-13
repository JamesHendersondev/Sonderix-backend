# Operations Runbook
This document provides essential information for deploying, managing, and monitoring the Sonderix backend in a production environment.

## Environment Variables
All runtime configuration follows the Twelve-Factor App pattern and is sourced exclusively from environment variables. Set these through your orchestrator or secret manager—never bake them into images.

| Variable Name | Description | Required |
| :--- | :--- | :--- |
| `NODE_ENV` | Sets the runtime environment (`development`, `production`, or `test`). | Yes |
| `PORT` | HTTP port the Express server listens on; defaults to `3000`. | No |
| `AUTH_ISSUER` | Issuer claim embedded in signed JWTs. | Yes |
| `JWT_ALG` | JWT signing algorithm; keep aligned with the key material. | No |
| `JWT_KID` | Key identifier placed in JWT headers to enable rotation. | Yes |
| `JWT_PRIVATE_KEY_PEM_BASE64` | Base64-encoded PEM private key used for signing JWTs. | Yes |
| `JWT_PUBLIC_KEY_PEM_BASE64` | Base64-encoded PEM public key used for verifying JWTs. | Yes |
| `ACCESS_TOKEN_TTL` | Access token lifetime in seconds (default `600`). | No |
| `REFRESH_TOKEN_ABSOLUTE_TTL` | Absolute refresh session expiry in seconds (default `2592000`). | No |
| `REFRESH_TOKEN_IDLE_TTL` | Idle timeout before a refresh session is revoked (seconds). | No |
| `REFRESH_TOKEN_PEPPER` | Secret pepper appended before hashing refresh tokens. | Yes |
| `COOKIE_REFRESH_NAME` | Name of the refresh token cookie. | No |
| `COOKIE_DOMAIN` | Domain scope applied to the refresh token cookie. | Yes |
| `COOKIE_SECURE` | Controls the `Secure` flag on the refresh token cookie. | No |
| `COOKIE_SAMESITE` | SameSite policy applied to the refresh token cookie. | No |
| `COOKIE_REFRESH_PATH` | URL path scope for the refresh token cookie. | Yes |
| `ADMIN_EMAIL` | Email address provisioned for the seeded administrator. | Yes |
| `ADMIN_PASSWORD` | Bootstrap password for the seeded administrator. | Yes |
| `ENCRYPTION_KEY` | Symmetric key (32+ chars) for encrypting sensitive payloads. | Yes |
| `STRIPE_SECRET_KEY` | Stripe secret API key for server-to-server calls. | Yes |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret used to verify callbacks. | Yes |
| `STRIPE_PRODUCT_ID` | Stripe product identifier for subscription plans. | Yes |
| `STRIPE_PRO_PLAN_PRICE_ID` | Stripe price ID mapped to the Pro subscription. | Yes |
| `STRIPE_ENTERPRISE_PLAN_PRICE_ID` | Stripe price ID mapped to the Enterprise subscription. | Yes |
| `POSTGRES_USER` | Username for the local Docker Compose Postgres service. | No |
| `POSTGRES_PASSWORD` | Password for the local Docker Compose Postgres service. | No |
| `POSTGRES_DB` | Primary Postgres database name used by local containers. | No |
| `POSTGRES_TEST_DB` | Postgres database name reserved for automated tests. | No |
| `DATABASE_URL` | PostgreSQL connection string consumed by Prisma. | Yes |
| `REDIS_URL` | Redis connection string powering BullMQ and caching. | Yes |
| `CORS_ORIGIN` | Whitelisted origin for CORS requests. | No |
| `LOG_LEVEL` | Minimum severity emitted by the application logger. | No |
| `GRACEFUL_SHUTDOWN_TIMEOUT` | Milliseconds to wait before forcing process shutdown. | Yes |
| `FRONTEND_URL` | Public frontend URL used for redirects and security checks. | Yes |
| `LOG_ERRORS` | Enables console error logging when set to `true`. | No |
| `SMTP_HOST` | Primary SMTP host for outbound email. | Yes |
| `SMTP_PORT` | Port for the primary SMTP server (465 SSL, 587 TLS, etc.). | Yes |
| `SMTP_SECURE` | Indicates whether the primary SMTP channel uses TLS/SSL. | No |
| `SMTP_USER` | Username for the primary SMTP account. | Yes |
| `SMTP_PASS` | Password or API key for the primary SMTP account. | Yes |
| `SMTP_FROM` | Default sender address used in transactional emails. | Yes |
| `SMTP_FALLBACK_HOST` | Optional fallback SMTP host for redundancy. | No |
| `SMTP_FALLBACK_PORT` | Optional port for the fallback SMTP server. | No |
| `SMTP_FALLBACK_SECURE` | Optional TLS/SSL flag for the fallback SMTP server. | No |
| `SMTP_FALLBACK_USER` | Optional username for fallback SMTP credentials. | No |
| `SMTP_FALLBACK_PASS` | Optional password or API key for fallback SMTP credentials. | No |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud identifier for media storage. | Yes |
| `CLOUDINARY_API_KEY` | Cloudinary API key for authenticated requests. | Yes |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret used to sign requests. | Yes |

> The runtime schema also enforces `AUTH_AUDIENCE`. Ensure it is defined in production even though it is not present in the template file.

## Deployment Lifecycle

#### **Production Build**
The production artifact is a Docker image built via the multi-stage `Dockerfile`. Stage one (`builder`) installs dependencies and compiles the TypeScript sources. Stage two (`production`) copies the compiled JavaScript and `node_modules` needed at runtime into a minimal Node.js Alpine image, trimming attack surface and image size.

#### **Continuous Deployment**
The workflow in `.github/workflows/ci.yml` runs on every push to `main`:
1. **Test & Lint:** Executes the full automated suite; failures block the pipeline.
2. **Build & Push:** Builds a Docker image, tags it with the Git commit SHA, and pushes it to the configured container registry.
3. **Deploy:** Signals the production environment to pull the new image and perform a rolling update so traffic continues without downtime.

#### **Database Management**
Schema changes are delivered through Prisma Migrate. Run `npm run db:migrate:deploy` against production to apply migrations atomically. For fresh environments, follow with `npm run db:seed` to provision essential data such as the initial admin account.

## Monitoring & Observability
The application is instrumented so operators can track health, performance, and workload saturation.

#### **Health Checks**
- **Liveness Probe — `GET /healthz`:** Returns `200 OK` while the Node.js process is responsive. Configure your orchestrator to use this probe to restart unhealthy containers.
- **Readiness Probe — `GET /readyz`:** Verifies critical dependencies (PostgreSQL, Redis) and returns `200 OK` only when the instance can serve traffic. Point load balancers at this probe before routing requests.

#### **Metrics**
- **Prometheus Endpoint — `GET /metrics`:** Exposes runtime metrics in Prometheus format for scraping.
- **Key Metrics to Watch:**
  - `http_request_duration_seconds`: Tracks API latency. Spikes indicate bottlenecks or downstream degradation.
  - `http_requests_total` (by status code): Monitors traffic levels and error rates. A rise in `5xx` responses signals server-side failures.
  - `bullmq_queue_jobs_waiting`: Measures the backlog in BullMQ queues. A sustained climb means workers are unhealthy or underscaled.

#### **Structured Logging**
All logs are written as structured JSON to `stdout`. Production clusters should forward these streams to a centralized aggregator (DataDog, Logstash, etc.) for retention and alerting. Every log line includes a `requestId`, enabling end-to-end tracing of individual requests across services and workers.

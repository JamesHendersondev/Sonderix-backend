# Sonderix Backend Architecture

The Sonderix backend powers authentication, billing, and account automation for the wider platform. It favors explicit contracts, predictable operational characteristics, and layered security. This narrative describes how the moving parts fit together so maintainers can extend the system without regressing its guarantees.

## Architectural Tenets

- **Hexagonal application core:** Everything inside `src/modules` is written against ports (interfaces) and receives dependencies from the edges. HTTP, queues, schedulers, and persistence are all adapters layered on afterwards, keeping the business logic pure and testable.
- **12-factor aligned services:** Configuration enters through validated environment variables, runtime state is externalized, and individual processes remain disposable. This makes the application a good citizen in container orchestrators.
- **Security by composition:** Input validation, CSRF defenses, role-aware routing, structured error handling, and cryptographic hygiene are stacked together. No single guardrail is trusted on its own.
- **Observability first:** Structured logging, metrics, and health probes are built into the request path so that every feature ships with introspection hooks by default.
- **Async by default:** Anything that can leave the HTTP critical path does. Email, billing reconciliation, and analytics events run through BullMQ workers so user-facing endpoints stay responsive.

## Runtime Topology

The deployment produces two long-lived processes plus on-demand utilities:

| Process | Entry Point | Responsibility |
| --- | --- | --- |
| API server | `src/app.ts` | Serves HTTP/HTTPS traffic, exposes metrics, and terminates CSRF tokens. |
| Background worker | `src/worker.ts` | Consumes BullMQ queues for transactional email, Stripe webhooks, and deferred clean-up tasks. |
| Maintenance tasks | npm scripts | Prisma migrations, seeding, and database verification jobs executed as one-off tasks. |

Workers and web processes share Redis (queues, cache) and PostgreSQL (primary data store). Assets and email services are delegated to Cloudinary and SMTP providers respectively.

## Request Lifecycle (HTTP)

1. **Ingress:** A load balancer or API gateway terminates TLS and forwards traffic to the Express layer. Sticky sessions are not required because authentication is stateless.
2. **Cross-cutting middleware:** Global middleware applies security headers (`helmet`), enforces origin policy (`cors`), and initializes the CSRF token utilities. Request-scoped correlation IDs are attached for traceability.
3. **Validation boundary:** Feature routers (for example `auth.routes.ts`) chain the `validate` middleware to coerce and validate payloads using Zod schemas before controllers see them.
4. **Authentication and authorization:** `authMiddleware` reconstructs the session from a JWT access token. Feature-specific guards can layer on role checks or feature flag gates by inspecting the `req.user` payload.
5. **Application orchestration:** Controllers translate an HTTP intent into service calls. They pass typed DTOs, orchestrate side effects, and normalize responses while catching and forwarding errors to centralized handlers.
6. **Domain services:** Services encapsulate business rules, enforce invariants, and coordinate repositories, caches, and queues. They have no concept of HTTP and can be reused by workers or CLI tools.
7. **Persistence and integration:** Repository modules wrap Prisma client calls and expose narrow, intention-revealing functions. Outbound integrations (Stripe, Cloudinary, SMTP) live inside `src/lib` adapters so they can be swapped or mocked.
8. **Response:** Data returns to the controller, which shapes the final payload and status code. Errors bubble to the global error handler, which maps `AppError` instances into deterministic JSON structures.

## Module Boundaries

- `src/modules/auth`: Registration, login, session rotation, two-factor verification, CSRF token issuance, and account verification flows.
- `src/modules/users`: User profile maintenance, account preferences, and linkages to billing records.
- `src/modules/billing`: Stripe orchestration, subscription state machines, webhook reconciliation, invoice syncing.
- `src/modules/account` and `src/modules/admin`: Higher-privilege workflows, compliance reporting, and user lifecycle automation.
- `src/modules/tfa`: Time-based one-time password (TOTP) enrollment, recovery, and device attestation.

Each module exposes a `*.routes.ts` entry point, a controller layer, service layer, repositories, and DTO definitions. Shared concerns live under `src/shared` (middleware, errors, helpers) and `src/utils` (stateless helpers).

## Data Management

- **PostgreSQL via Prisma:** Normalized schemas capture users, sessions, verification tokens, billing entities, and audit trails. Prisma migrations define the canonical schema and run in CI/CD and local environments.
- **Redis:** Provides two functions. It backs BullMQ queues for deferred work and stores short-lived caches (e.g. login throttling, rate limits).
- **Session rotation:** Refresh tokens are hashed (HMAC) with a pepper before storage. Each refresh produces a new record with replay detection. Grace intervals let mobile clients recover from race conditions without widening attack surface.
- **Sensitive data:** Passwords are bcrypt-hashed with per-user salts. Verification tokens are hashed and time-boxed. Secrets never leave the server unencrypted.

## Security Controls

- **Input validation:** Every public-facing entry point couples with Zod schemas. Invalid payloads short-circuit before touching services.
- **Error normalization:** `AppError` carries user-facing messages, HTTP status, and operational flags. Unknown errors are masked as `UNEXPECTED_ERROR` to avoid leaking internals.
- **Audit logging:** Critical flows (auth, billing) log structured events with request identifiers, user IDs, and correlation metadata. Logs are designed to be machine-parseable.
- **Secrets management:** `env.ts` hydrates configuration using Zod. Missing or malformed values cause the process to crash fast, preventing half-configured deployments.
- **CSRF strategy:** The double-submit cookie pattern issues an HTTP-only refresh cookie plus a header-supplied token. Access tokens remain header-bound to prevent token theft via XSS.

## Async Workflows

- **Email delivery:** Controllers enqueue jobs on `emailQueue`. Workers hydrate templates and call SMTP providers. Retries follow exponential backoff with dead-letter queues for manual recovery.
- **Billing reconciliation:** Stripe webhook handlers enqueue work so the API does not hold webhook connections open. Workers validate signatures, update subscriptions, and emit audit logs.
- **Periodic clean-up:** Cron-like jobs invalidate expired sessions, clear stale verification tokens, and compact caches. These jobs run as idempotent BullMQ repeatable jobs.

## Observability Stack

- **Metrics:** The `/metrics` endpoint exposes Prometheus format counters, histograms, and gauges. Operations rely on latency histograms and queue depth to dial capacity.
- **Logging:** Pino streams JSON logs to stdout. The logger attaches `requestId`, user context, and duration data on every request. Workers adopt the same logger so traces span processes.
- **Health probes:** `/healthz` and `/readyz` implement liveness and readiness checks. Readiness validates the database and Redis connections before admitting traffic.

## Extensibility Guidelines

1. Keep business logic inside services. Repositories must not contain business rules beyond persistence concerns.
2. Favor composition over inheritance. Add smaller services or helpers rather than creating god objects.
3. Design new routes to be additive and version-aware. Breaking changes require explicit version bumping or feature flags.
4. Write integration tests for workflows that cross more than one module. Unit tests should mock repositories and adapters.
5. Ensure every new queue job handles retries, backoff, and idempotency. Use deterministic job IDs where practical.

Use this document as the north star when planning significant changes. Architectural conversations should reference these principles so the system remains coherent as it grows.

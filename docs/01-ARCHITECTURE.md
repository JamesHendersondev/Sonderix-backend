# Sonderix Backend Architecture

The Sonderix backend powers a secure and scalable platform that handles user authentication, multi-factor onboarding, session management, and subscription billing workflows. This document captures the architectural rationale so that senior contributors can extend the system while preserving the integrity of its core design.

## Core Architectural Principles

- **Hexagonal (Ports & Adapters) Architecture:** Domain logic inside `src/modules` never depends on transport or infrastructure details; adapters in `src/lib` and `src/modules/*/controllers` translate between the outside world and the core application contracts.
- **Twelve-Factor App:** Configuration lives in environment variables, logs flow as structured event streams, and processes remain stateless, making the service ready for container orchestration and ephemeral cloud environments.
- **Stateless Authentication with Stateful Revocation:** Access tokens are short-lived JWTs for horizontal scalability, while refresh tokens stay anchored to the `Session` table so we can rotate, revoke, and inspect them without sacrificing performance.
- **Security-in-Depth:** We layer defenses—network gating, strict validation, CSRF tokens, hardened security headers, and role-aware authorization—so a single control failure cannot compromise the platform.

## Request Lifecycle

1. **Network Edge:** Traffic terminates at the load balancer, which enforces TLS and routes requests to healthy application instances.
2. **Web Layer:** Express receives the request and runs cross-cutting middleware such as `helmet` for headers, `cors` for origin policy, and the CSRF middleware wired through `csurf`.
3. **Routing & Validation:** Feature routers fan the request into the correct controller, and the `validate` middleware hydrates and checks Zod DTOs before the payload reaches application logic.
4. **Authentication & Authorization:** `authMiddleware` verifies the JWT-derived session, while `authorizeMiddleware` (where applicable) checks the caller’s role or permissions.
5. **Application Layer:** Controllers orchestrate request-specific workflows and delegate to service methods that encapsulate business rules and invariants.
6. **Data Access Layer:** Services rely on repositories to interact with Prisma models, isolating persistence logic and keeping business code storage-agnostic.
7. **Infrastructure Layer:** Long-running or side-effect-heavy work—email, notifications, audits—moves onto BullMQ queues so HTTP handlers stay responsive.
8. **Response:** Results bubble back through the controller, which shapes the payload and status code before Express serializes the response to the client.

## Directory Structure

- `src/config`: Centralized, validated environment configuration that bootstraps runtime settings.
- `src/lib`: Third-party client initializers and adapters (Prisma, Redis, Pino) shared across modules.
- `src/modules`: Core application features arranged by domain (auth, users, billing) following the service-repository pattern.
- `src/shared`: Cross-cutting utilities, middleware, DTO helpers, and error handling primitives reused by every module.
- `tests`: Comprehensive automated suites covering unit, integration, and contract scenarios.
- `src/worker.ts`: Background worker entry point that processes BullMQ jobs independently of the web process.

## Key Decisions & Rationale

- **Environment Validation (Zod):** We parse `process.env` with Zod on startup so deployments fail fast when configuration is missing or malformed, giving us deterministic runtime parity across environments.
- **Logging (Pino):** Pino emits high-throughput JSON logs that slot directly into centralized logging stacks, providing schema-driven observability without introducing latency overhead.
- **Asynchronous Jobs (BullMQ/Redis):** Offloading non-critical work to BullMQ keeps API responses snappy, shields users from third-party hiccups, and gives us retriable, observable job pipelines.
- **Authentication (Rotating Refresh Tokens):** Binding refresh tokens to sessions with rotation and replay detection lets us invalidate individual devices quickly and neutralize stolen tokens without nuking every session.
- **File Uploads (Pre-signed URL Pattern):** Clients upload directly to Cloudinary with scoped, short-lived URLs, reducing server load, shrinking attack surface, and scaling elastically with storage demand.
- **CSRF Protection (Double Submit Cookie):** Pairing an HTTP-only cookie with a request header ensures that only scripts executing in the authenticated browser context can access protected endpoints, mitigating CSRF attempts.

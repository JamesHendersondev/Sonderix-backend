# Sonderix Backend

> **Status:** Active development. Foundation services, tooling, and QA pipelines are stable while feature work continues to expand the platform.

Sonderix Backend is the core API that powers authentication, billing, and account automation for the Sonderix product suite. It embraces a modular architecture (router -> controller -> service) coupled with explicit security controls so teams can ship features quickly without regressing safety, performance, or operability.

---

## Highlights
- Opinionated architecture that isolates business logic in services, persistence in repositories, and transport in adapters.
- Hardened authentication stack featuring rotating refresh tokens, TOTP-based MFA, CSRF protection, and device-scoped sessions.
- Stripe-backed billing workflows with webhook reconciliation, subscription state machines, and usage audit trails.
- Built-in asynchronous job processing (BullMQ) for email delivery, billing tasks, and long-running workflows.
- Structured logging, Prometheus metrics, and health probes for out-of-the-box observability.

## Technology Stack

| Area | Tooling | Notes |
| --- | --- | --- |
| Runtime | Node.js 20.x, TypeScript | Compiled with `tsc` and bundled per-environment. |
| Web framework | Express | Extended with modular routers and custom middleware. |
| ORM | Prisma | Typed access to PostgreSQL; migrations drive schema evolution. |
| Queueing | BullMQ + Redis | Manages transactional email and background jobs. |
| Authentication | JWT, bcrypt, TOTP | Stateless access tokens, stateful refresh revocation. |
| Billing | Stripe | Handles subscriptions, invoicing, and webhook ingestion. |
| Observability | Pino, Prometheus | Structured logs and metrics endpoints for SREs. |

## Getting Started

1. Clone the repository and install dependencies:
   ```bash
   git clone https://github.com/HenryHendersonDev/Sonderix-backend.git
   cd Sonderix-backend
   npm install
   ```
2. Copy environment defaults and start local services:
   ```bash
   cp .env.example .env
   docker compose up -d
   npm run db:migrate:dev
   npm run db:seed:dev
   ```
3. Run the stack:
   ```bash
   npm run dev      # API server with hot reload
   npm run worker   # BullMQ worker for background jobs
   ```

Refer to [docs/02-ONBOARDING.md](docs/02-ONBOARDING.md) for a comprehensive tour that covers daily workflows, troubleshooting, and collaboration expectations.

## Project Layout

- `src/app.ts` - Express bootstrap with global middleware, metrics, and error handling.
- `src/modules/*` - Feature modules (auth, billing, users, admin) with `routes -> controller -> service -> repository` layering.
- `src/shared` - Cross-cutting utilities (validation, middleware, error primitives, constants).
- `src/lib` - Infrastructure adapters (Prisma client, Redis connection, BullMQ queue factory, logger).
- `prisma/` - Prisma schema, migrations, and seed scripts.
- `tests/` - Vitest suites covering unit, integration, and contract-level scenarios.
- `docs/` - Living architecture, onboarding, and operations manuals.

## Development Scripts

- `npm run dev` - Start the API server in watch mode.
- `npm run worker` - Start the BullMQ worker in watch mode.
- `npm run test` - Execute the entire Vitest suite once.
- `npm run test:watch` - Run tests in interactive watch mode.
- `npm run lint` / `npm run format:check` - Enforce code style and formatting.
- `npm run typecheck` - Run a strict TypeScript pass without emitting code.
- `npm run db:migrate:dev` / `npm run db:migrate:deploy` - Apply migrations locally or in CI/CD.
- `npm run db:seed:dev` - Seed development data (admin users, fixtures).

## Observability Checklist

- `GET /healthz` - Liveness probe used by the orchestrator to restart unhealthy pods.
- `GET /readyz` - Readiness probe that validates database and Redis connectivity before routing traffic.
- `GET /metrics` - Prometheus endpoint exporting request latency, queue depth, and process metrics.
- Structured JSON logs - Streamed via Pino with `requestId`, user context, and module metadata for traceability.

## Documentation Index

- [Architecture Narrative](docs/01-ARCHITECTURE.md) - End-to-end system design, module boundaries, and guiding principles.
- [API Reference Index](docs/api/README.md) - Module-by-module HTTP contract with quick navigation into each endpoint catalogue.
- [Developer Onboarding](docs/02-ONBOARDING.md) - Local setup, daily workflows, and collaboration guardrails.
- [Operations Runbook](docs/03-OPERATIONS.md) - Deployment, monitoring, incident response, and compliance procedures.

## License

This project is proprietary and distributed under an `UNLICENSED` notice. External redistribution or derivative works require explicit written approval.

# System Architecture

This document describes the high-level architecture of the Sonderix Backend. It is designed to help developers understand the request lifecycle, the separation of concerns, and the data flow through the system.

## 1. The Hexagonal Philosophy

We follow a **Modular Monolith** structure inspired by **Hexagonal Architecture (Ports and Adapters)**. The core principle is that **Business Logic** should be isolated from **Infrastructure**.

- **The Core (Application Layer):** Contains the business rules (`Services`). It doesn't know about HTTP, SQL, or Redis. It just knows "User" and "Billing".
- **The Ports (Interfaces):** The Core defines interfaces for what it needs.
- **The Adapters (Infrastructure Layer):** The implementation of those interfaces.
  - **Primary Adapters (Driving):** Things that _start_ an action. (e.g., `Controllers` reacting to HTTP requests).
  - **Secondary Adapters (Driven):** Things the application _calls_. (e.g., `Repositories` calling Prisma, `BillingService` calling Stripe).

## 2. Runtime Topology

The deployment produces two long-lived processes plus on-demand utilities:

| Process        | Entry Point     | Responsibility                                                                                |
| -------------- | --------------- | --------------------------------------------------------------------------------------------- |
| **API Server** | `src/index.ts`  | Serves HTTP/HTTPS traffic, exposes metrics, and terminates CSRF tokens.                       |
| **Worker**     | `src/worker.ts` | Consumes BullMQ queues for transactional email, Stripe webhooks, and deferred clean-up tasks. |
| **Tasks**      | npm scripts     | Prisma migrations, seeding, and database verification jobs executed as one-off tasks.         |

## 3. The Request Lifecycle

When an HTTP request hits the API (e.g., `POST /api/v1/auth/login`), it flows through these distinct stages:

1.  **Ingress & Middleware:**
    - `Helmet`: Sets security headers.
    - `RateLimiter`: Checks Redis to ensure the IP isn't spamming.
    - `Idempotency`: Checks if this request ID has already been processed.
2.  **Routing & Validation:**
    - The router directs traffic to the correct module (e.g., `auth.routes.ts`).
    - **Zod Middleware** validates the payload _before_ it reaches the controller. Invalid payloads trigger a 400 error immediately.
3.  **Controller (Adapter):**
    - Translates HTTP inputs (body, params, user context) into a Service call.
    - **Rule:** Controllers contain _no_ business logic.
4.  **Service (Domain):**
    - Executes business logic (e.g., "Hash password", "Check 2FA", "Calculate Proration").
    - Orchestrates dependencies (Repositories, Queues).
5.  **Repository (Persistence):**
    - Executes SQL via Prisma.
    - Handles Caching (Read-through to Redis).
    - **Transactional Outbox:** If writing data, it creates a `CacheInvalidationEvent` in the same transaction to ensure consistency.

## 4. Async Workflows

We use **BullMQ** (Redis-backed queue) for tasks that shouldn't block the HTTP response:

- **Email Delivery:** Controllers enqueue jobs on `emailQueue`. Workers hydrate templates and call SMTP providers.
- **Billing Reconciliation:** Stripe webhooks are pushed to a queue immediately to return a 200 OK to Stripe, then processed asynchronously to update database state.

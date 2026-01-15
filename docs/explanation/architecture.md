# System Architecture

This document describes the high-level architecture of the Sonderix Backend. It is designed to help developers understand the request lifecycle, the separation of concerns, and the data flow through the system.

## 1. The Hexagonal Philosophy

We follow a **Modular Monolith** structure inspired by **Hexagonal Architecture (Ports and Adapters)**. The core principle is that **Business Logic** should be isolated from **Infrastructure**.

- **The Core (Application Layer):** Contains the business rules (`Services`). It doesn't know about HTTP, SQL, or Redis. It just knows "User" and "Billing".
- **The Ports (Interfaces):** The Core defines interfaces for what it needs.
- **The Adapters (Infrastructure Layer):** The implementation of those interfaces.
  - **Primary Adapters (Driving):** Things that _start_ an action. (e.g., `Controllers` reacting to HTTP requests).
  - **Secondary Adapters (Driven):** Things the application _calls_. (e.g., `Repositories` calling Prisma, `BillingService` calling Stripe).

## 2. The Request Lifecycle

When an HTTP request hits the API (e.g., `POST /api/v1/auth/login`), it flows through these distinct stages:

### Stage 1: The Web Layer (Express)

1.  **Entry Point (`src/app.ts`):** The request enters via Express.
2.  **Global Middleware:**
    - `Helmet`: Sets security headers.
    - `RateLimiter`: Checks Redis (`rate-limit.middleware.ts`) to ensure the IP isn't spamming.
    - `Idempotency`: Checks if this request ID has already been processed (`idempotency.middleware.ts`).
3.  **Router:** Directs the request to the correct module (e.g., `src/modules/auth/auth.routes.ts`).
4.  **Validation Middleware:** Uses **Zod** schemas (e.g., `auth.dto.ts`) to validate the request body _before_ it reaches the controller. If invalid, it throws a 400 error immediately.

### Stage 2: The Adapter Layer (Controller)

5.  **Controller (`AuthController`):**
    - Receives the validated DTO (Data Transfer Object).
    - Calls the appropriate method in the `AuthService`.
    - **Crucial:** The Controller _never_ contains business logic. It translates HTTP inputs to Service calls, and Service results back to standardized HTTP JSON responses (using `BaseController`).

### Stage 3: The Application Layer (Service)

6.  **Service (`AuthService`):**
    - Contains the "Thinking" (e.g., "Check password", "Check 2FA status", "Generate Tokens").
    - Uses `UserGuardService` to ensure the user exists and is in a valid state.
    - Calls `AuthRepository` to fetch/save data.
    - Calls `EmailQueue` (`src/lib/queue.ts`) to schedule background jobs.

### Stage 4: The Data Access Layer (Repository)

7.  **Repository (`AuthRepository`):**
    - The _only_ place where `prisma` is imported.
    - Executes the actual SQL queries.
    - **Caching Strategy:** Checks Redis first (via `CacheService`). If missing, hits DB, then populates Redis.
    - **Outbox Pattern:** If writing data, it creates a `CacheInvalidationEvent` in the same transaction to ensure the distributed cache stays consistent.

## 3. Dependency Injection (DI)

We use **`tsyringe`** to manage dependencies (`src/container.ts`). This allows us to "swap out" parts of the system easily (especially for testing).

- **Singleton Scope:** Services and Repositories are singletons. They are instantiated once at startup.
- **Injection:** Classes receive their dependencies in the constructor via the `@inject()` decorator.

## 4. Asynchronous Processing

We use **BullMQ** (Redis-backed queue) for tasks that shouldn't block the HTTP response:

- **Sending Emails:** The API adds a job to `emailQueue` and returns 200 OK immediately.
- **The Worker:** A separate process (`src/worker.ts`) picks up the job and executes it. If it fails, BullMQ handles retries automatically.

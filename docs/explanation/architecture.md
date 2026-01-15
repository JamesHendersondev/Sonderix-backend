# System Architecture

This document describes the high-level architecture of the Sonderix Backend. It is designed to help developers understand the request lifecycle, the separation of concerns, and the data flow through the system.

## 1. The Hexagonal Philosophy

We follow a **Modular Monolith** structure inspired by **Hexagonal Architecture (Ports and Adapters)**. The core principle is that **Business Logic** should be isolated from **Infrastructure**.

- **The Core (Application Layer):** Contains the business rules (`Services`). It focuses on domain logic like "User" and "Billing".
- **The Adapters (Infrastructure Layer):** The implementation of interfaces.
  - **Primary Adapters (Driving):** `Controllers` that react to HTTP requests.
  - **Secondary Adapters (Driven):** `Repositories` that communicate with Prisma/PostgreSQL.

## 2. The Request Lifecycle

When an HTTP request hits the API (e.g., `POST /api/v1/auth/login`), it flows through these distinct stages:

### Stage 1: The Web Layer (Express)

1.  **Entry Point (`src/app.ts`):** The request enters via Express.
2.  **Global Middleware:**
    - `Helmet`: Sets security headers.
    - `RateLimiter`: Checks Redis (`rate-limit.middleware.ts`) to ensure the IP isn't spamming.
    - `Idempotency`: Checks if this request ID has already been processed (`idempotency.middleware.ts`).
3.  **Router:** Directs the request to the correct module (e.g., `src/modules/auth/auth.routes.ts`).
4.  **Validation Middleware:** Uses **Zod** schemas to validate the request body _before_ it reaches the controller.

### Stage 2: The Adapter Layer (Controller)

5.  **Controller (`AuthController`):**
    - Receives the validated DTO (Data Transfer Object).
    - Calls the appropriate method in the `AuthService`.
    - Translates Service results back to standardized HTTP JSON responses.

### Stage 3: The Application Layer (Service)

6.  **Service (`AuthService`):**
    - Executes business logic (e.g., "Check password", "Check 2FA status").
    - Uses `UserGuardService` to ensure the user exists and is in a valid state.
    - Calls `AuthRepository` to fetch/save data.

### Stage 4: The Data Access Layer (Repository)

7.  **Repository (`AuthRepository`):**
    - Executes the actual SQL queries via Prisma.
    - **Security Check:** For every authenticated request, the system verifies the session validity against the database/cache to ensure immediate revocation capability.
    - **Outbox Pattern:** If writing data, it creates a `CacheInvalidationEvent` in the same transaction to ensure distributed cache consistency.

## 3. Dependency Injection (DI)

We use **`tsyringe`** to manage dependencies (`src/container.ts`). This allows us to inject Repositories into Services, facilitating easier unit testing and modularity.

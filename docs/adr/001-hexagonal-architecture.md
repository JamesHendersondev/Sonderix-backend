# 1. Adoption of Modular Monolith (Hexagonal Architecture)

- **Status:** Accepted
- **Date:** 2026-01-15

## Context

As the application scales, maintaining strict boundaries between business logic and infrastructure is essential for long-term maintainability and testing.

## Decision Outcome

We chose a **Modular Monolith** structure based on **Hexagonal Architecture (Ports and Adapters)** principles.

- Code is grouped by **Domain** (e.g., `/modules/auth`, `/modules/billing`) rather than technical layer.
- **Dependency Injection** (`tsyringe`) is used to manage dependencies.
- **Repositories** act as adapters, isolating the database logic from the business rules.

## Consequences

- **Maintainability:** **Decoupling.** Changes to infrastructure (e.g., swapping email providers or database ORMs) do not impact the core business logic.
- **Testability:** **Mocking.** Services can be easily tested in isolation by mocking the Repository layer.
- **Trade-off:** **Verbosity.** This architecture requires creating distinct files for Services, Controllers, and Repositories, favoring explicit structure over brevity.

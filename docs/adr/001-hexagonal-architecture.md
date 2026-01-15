# 1. Adoption of Hexagonal Architecture (Modular Monolith)

- **Status:** Accepted
- **Date:** 2026-01-15

## Context

As the application grows, a traditional MVC (Model-View-Controller) structure where code is grouped by technical layer (`/controllers`, `/services`) leads to "Spaghetti Code" and tight coupling. We needed a structure that supports scalability and testability.

## Decision Outcome

We chose a **Modular Monolith** structure based on **Hexagonal Architecture (Ports and Adapters)**.

- Code is grouped by **Domain** (`/modules/auth`, `/modules/billing`).
- **Dependency Injection** (`tsyringe`) is used to decouple layers.
- **Repositories** act as adapters for the database.

## Consequences

- **Positive:** High testability (easy to mock repositories).
- **Positive:** Clear boundaries; modifying "Billing" doesn't break "Auth".
- **Negative:** More boilerplate files (Interface, Service, Repository, Controller) for simple features.

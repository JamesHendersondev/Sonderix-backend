# 🏛️ Architecture Decision Records (ADRs)

We maintain a log of significant technical decisions to provide context for future contributors. These records explain the _why_ behind major technical choices.

## Decision Log

- **[ADR-001: Adoption of Hexagonal Architecture](./001-hexagonal-architecture.md)**
  - _Status:_ Accepted
  - _Why:_ To decouple business logic from infrastructure and improve testability.

- **[ADR-002: Transactional Outbox for Cache](./002-transactional-outbox.md)**
  - _Status:_ Accepted
  - _Why:_ To ensure eventual consistency between PostgreSQL and Redis without race conditions.

- **[ADR-003: Stateless Authentication](./003-stateless-auth.md)**
  - _Status:_ Accepted
  - _Why:_ To allow horizontal scaling while maintaining security via refresh token rotation.

## Resources

- [ADR Template](./TEMPLATE.md) - Copy this when proposing a new decision.

---

[⬅️ Back to Documentation Index](../README.md) | [🏠 Back to Project Home](../../README.md)

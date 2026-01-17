# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-01-16

### Added

- **Authentication:** Complete hybrid flow (JWT + HttpOnly Cookie) with Refresh Token Rotation.
- **Security:** Two-Factor Authentication (TOTP), Rate Limiting (Redis-backed), CSRF Protection (Double-Submit), and Helmet CSP.
- **User Management:** Registration, Email Verification, Password Reset, and Avatar Uploads (Cloudinary).
- **RBAC:** Role-Based Access Control with `ADMIN` and `MEMBER` roles.
- **Billing:** Stripe integration for subscriptions (Starter, Pro, Enterprise) with Webhook handling.
- **Architecture:** Modular Monolith design using Hexagonal Architecture and Dependency Injection (`tsyringe`).
- **Performance:** Distributed Caching with Redis, Circuit Breakers, and Transactional Outbox pattern for consistency.
- **Observability:** OpenTelemetry tracing, Prometheus metrics, and structured logging (Pino).

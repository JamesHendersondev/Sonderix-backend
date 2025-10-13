# API Reference Index

The Sonderix HTTP contract is documented per module (router → controller → service). This index provides a single landing page so you can jump straight to the endpoints you need without hunting through individual Markdown files.

## How to Use This Index
- **Start here when integrating** – scan the catalogue below for the module you are working on, then follow the per-module reference for payloads, examples, and error envelopes.
- **Pair with onboarding** – [docs/02-ONBOARDING.md](../02-ONBOARDING.md) covers environment setup and tooling expectations if you are new to the project.
- **Validate flows with tests** – end-to-end scenarios live under `tests/e2e/*` and mirror the happy-path sequences described in each reference.

## Module Catalogue

| Module | Base Path | Scope | Reference |
| --- | --- | --- | --- |
| Authentication | `/auth` | Registration, email verification, login, session rotation, CSRF, logout | [Auth API](../04-AUTH-API.md) |
| Two-Factor Auth | `/tfa` | TOTP enrollment, challenges, verification flows | [TFA API](../09-TFA-API.md) |
| Users | `/me` and related | Profile retrieval, updates, avatar lifecycle | [Users API](../05-USERS-API.md) |
| Account | `/account` | Subscription overviews, billing contacts, account metadata | [Account API](../06-ACCOUNT-API.md) |
| Billing | `/billing` | Subscription management, invoices, Stripe webhook reconciliation | [Billing API](../08-BILLING-API.md) |
| Admin | `/admin` | Administrative controls, user impersonation, and feature toggles | [Admin API](../07-ADMIN-API.md) |
| Health | `/healthz`, `/readyz`, `/metrics` | Observability probes and metrics | [Health API](../10-HEALTH-API.md) |

> Each reference follows a consistent pattern: conventions, endpoint catalogue, detailed request/response contracts, and notable flows. Skip directly to “Endpoint Catalogue” for a table view or “Endpoint Details” when you need payload specifics.

## Related Reading
- [Architecture Narrative](../01-ARCHITECTURE.md) – system design, module boundaries, and service layering.
- [Operations Runbook](../03-OPERATIONS.md) – deployment, monitoring, and incident handling.
- [Security Controls](../04-AUTH-API.md#flow-summary) – auth module flow summary includes the security handshake sequence relied upon by downstream modules.

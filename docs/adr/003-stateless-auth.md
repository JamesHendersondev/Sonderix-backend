# 3. Stateless Authentication with JWTs

- **Status:** Accepted
- **Date:** 2026-01-15

## Context

We need an authentication mechanism that scales horizontally without requiring sticky sessions or heavy database lookups on every request.

## Decision Outcome

We chose **Stateless JWTs (Access Tokens)** paired with **Stateful Refresh Tokens**.

- **Access Token:** Short-lived (10m), signed with RS256. Contains permissions (`role`). The server validates signature only (CPU bound, fast).
- **Refresh Token:** Long-lived, stored in HTTP-only cookie. Stored in DB (`Session` table). Used to rotate Access Tokens.

## Consequences

- **Positive:** Extremely fast API response times (no DB hit for Access Token validation).
- **Positive:** Supports multiple devices.
- **Negative:** Immediate revocation of Access Tokens is difficult (must wait 10m expiry).

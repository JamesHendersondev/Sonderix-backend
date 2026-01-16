# 3. Hybrid Stateful Authentication (JWT + Session)

- **Status:** Accepted
- **Date:** 2026-01-15

## Context

We require an authentication mechanism that provides the highest level of security, specifically the ability to **immediately revoke access** (e.g., when a user is banned, changes their password, or clicks "Log out of all devices").

## Decision Outcome

We chose a **Hybrid Stateful Authentication** approach.

- **The Token:** We use JWTs (Access Tokens) to carry the session information (`sid`) and user permissions (`role`) to the client in a type-safe manner.
- **The Check:** On **every** protected request, the `AuthMiddleware` extracts the `sid` (Session ID) from the JWT and verifies that this session exists and is valid in our persistence layer (Redis/Database).

## Consequences

- **Security:** **Immediate Revocation.** By deleting a session record in the database, the user's Access Token becomes instantly invalid. This allows for immediate account locking and ban enforcement.
- **Security:** **Session Control.** Users can view and revoke specific active sessions (e.g., "Log out of iPhone").
- **Trade-off:** **Database Load.** Unlike insecure stateless auth, this requires a lookup for every API request. This is an intentional investment of resources to ensure strict access control.

# 2. Transactional Outbox for Cache Invalidation

- **Status:** Accepted
- **Date:** 2026-01-15

## Context

We utilize a caching layer (Redis) to optimize read performance. Ensuring consistency between the primary database (PostgreSQL) and the cache is critical to prevent users from seeing stale data.

## Decision Outcome

We implemented the **Transactional Outbox Pattern**.

1.  Database updates do not write to Redis directly.
2.  Instead, a `CacheInvalidationEvent` is inserted into the PostgreSQL database **inside the same transaction** as the data update.
3.  A dedicated background worker processes these events to clear the relevant Redis keys.

## Consequences

- **Reliability:** **Atomic Operations.** The database update and the intent to clear the cache either both succeed or both fail. This eliminates the "Dual Write" problem where a server crash could leave the cache permanently stale.
- **Performance:** **Fast Writes.** The HTTP request does not need to wait for Redis operations to complete before returning a response to the user.
- **Trade-off:** **Eventual Consistency.** Cache invalidation happens asynchronously (typically within milliseconds), decoupling the write path from the cache maintenance logic.

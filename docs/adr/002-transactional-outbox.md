# 2. Transactional Outbox for Cache Invalidation

- **Status:** Accepted
- **Date:** 2026-01-15

## Context

We introduced a caching layer (Redis) to improve read performance. A naive implementation (`await db.update(); await redis.del();`) suffers from the **Dual Write Problem**. If the DB update succeeds but the Redis delete fails (or server crashes), the cache is permanently stale.

## Decision Outcome

We implemented the **Transactional Outbox Pattern**.

1.  Instead of deleting from Redis directly, we insert a `CacheInvalidationEvent` into the PostgreSQL database **inside the same transaction** as the data update.
2.  A background worker polls this table and deletes keys from Redis.

## Consequences

- **Positive:** Guarantees **Eventual Consistency**. The cache _will_ be cleared if the DB update commits.
- **Negative:** Slight latency (milliseconds) between update and cache clear.
- **Negative:** Added complexity (Worker process required).

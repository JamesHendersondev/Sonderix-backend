# Operations Runbook

This document captures deployment, runtime, and recovery procedures for the Sonderix Backend.

## Deployment Lifecycle

1.  **Build:** CI compiles TypeScript and runs tests. On success, it pushes a Docker image.
2.  **Migrate:** The release workflow runs `npm run db:migrate:deploy` against the target DB.
3.  **Rollout:** The orchestrator performs a rolling update. New pods only receive traffic after `/readyz` returns 200.

## Incident Response Playbooks

### Database CPU Spike

- **Symptoms:** High latency on all endpoints, timeouts on `/readyz`.
- **Action:** Check active connections. If a migration is locking tables, kill the migration process. If load is organic, scale read replicas or enable PgBouncer.

### Queue Backlog

- **Symptoms:** Emails not arriving, billing status not updating.
- **Action:** Check `npm run worker` logs. If the worker is stuck, restart the container. If the queue is flooded, scale up the worker replica count (Jobs are idempotent).

### Stripe Webhook Failures

- **Symptoms:** `S-BILLING.WEBHOOK_RECEIVED` is 200, but data isn't updating.
- **Action:** Check `bullmq_queue_jobs_failed` metrics. Fix the underlying data issue, then use the Stripe Dashboard to "Resend" the specific webhook events.

## Routine Maintenance

- **Key Rotation:** Rotate `JWT_PRIVATE_KEY_PEM_BASE64` every 90 days. Note: The current implementation supports single-key only. Rotation will invalidate existing Access Tokens immediately (users will need to use Refresh Tokens or re-login).
- **Secret Rotation:** If `REFRESH_TOKEN_PEPPER` is rotated, **all** existing user sessions will be invalidated immediately. Plan this as a maintenance window.

---

[⬅️ Back to Guides Index](./README.md)

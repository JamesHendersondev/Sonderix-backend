# Operations Runbook

The Sonderix operations runbook captures deployment, runtime, and recovery procedures needed to keep the production environment healthy. Use it as the single source of truth for SRE rotations and incident response.

## Environment Management

- All configuration is sourced from environment variables and validated in `src/config/env.ts`. Missing or malformed values cause the process to exit on boot.
- Production secrets live in the managed secret store (AWS Secrets Manager for the current deployment). CI/CD injects them at deploy time; they are never baked into images.
- Non-secret configuration (flags, timeouts) should still be set per-environment so that behavior changes are explicit and traceable.

### Required Variables

| Variable | Description | Notes |
| --- | --- | --- |
| `NODE_ENV` | `production` in prod, `staging` in pre-prod. | Drives logging verbosity. |
| `PORT` | Listening port for the API container. | Defaults to 3000 if unset. |
| `DATABASE_URL` | PostgreSQL connection string. | Must include `sslmode=require` in hosted environments. |
| `REDIS_URL` | Redis connection URI for BullMQ and caching. | Enforce TLS for managed Redis. |
| `AUTH_ISSUER` | Issuer applied to JWT tokens. | Matches the frontend domain. |
| `AUTH_AUDIENCE` | Audience claim for JWT tokens. | Required even if not listed in `.env.example`. |
| `JWT_PRIVATE_KEY_PEM_BASE64` / `JWT_PUBLIC_KEY_PEM_BASE64` | Base64 encoded signing keys. | Rotate every 90 days; keep previous key active until all sessions expire. |
| `REFRESH_TOKEN_PEPPER` | Pepper concatenated before hashing refresh tokens. | Store in secrets manager; rotation requires invalidating all sessions. |
| `ACCESS_TOKEN_TTL` / `REFRESH_TOKEN_ABSOLUTE_TTL` / `REFRESH_TOKEN_IDLE_TTL` | Token lifetimes in seconds. | Coordinate with frontend when tuning. |
| `COOKIE_REFRESH_NAME`, `COOKIE_DOMAIN`, `COOKIE_SECURE`, `COOKIE_SAMESITE`, `COOKIE_REFRESH_PATH` | Cookie configuration. | `COOKIE_SECURE=true` in production. |
| `ENCRYPTION_KEY` | 32-byte symmetric key for envelope encryption. | Rotate yearly; derived keys stored per ciphertext. |
| `STRIPE_*` | Keys and identifiers for Stripe integration. | Store in secrets manager; staging uses test keys. |
| `SMTP_*` | Primary SMTP credentials. | Renew passwords quarterly; keep fallback credential configured. |
| `CLOUDINARY_*` | Cloudinary API credentials. | Scoped to signed uploads only. |
| `GRACEFUL_SHUTDOWN_TIMEOUT` | Milliseconds before SIGTERM forces exit. | Set to at least 15000 to drain requests. |
| `FRONTEND_URL` | Trusted origin for CORS and CSRF validation. | Maintain a comma-separated list for multi-tenant frontends. |

Optional variables (log level, feature flags, experimental toggles) should be documented in the GitHub wiki so operators know when they are safe to change.

## Deployment Lifecycle

1. **Build:** CI compiles TypeScript, runs unit tests, and lints the codebase. On success it produces a Docker image tagged with the commit SHA and pushes it to the container registry.
2. **Publish:** The release workflow applies database migrations (`npm run db:migrate:deploy`) against the target environment in a pre-deploy step. Migrations are idempotent and run inside a transaction.
3. **Rollout:** The orchestrator (ECS, Kubernetes, or Nomad) performs a rolling update. Each new task receives traffic only after `/readyz` returns `200 OK`. Old tasks drain existing connections before termination.
4. **Post-deploy verification:** Operators hit the smoke-test checklist: `GET /healthz`, login via the UI, process a Stripe webhook in sandbox, and confirm queue depth is stable.

### Release Channels

- **Production:** Tagged commits (`vX.Y.Z`) trigger deployments. Only release managers may cut tags after verifying the changelog.
- **Staging:** Every merge to `main` deploys automatically. Use staging to validate migrations against real integrations (Stripe test mode, sandbox SMTP).
- **Preview environments:** Pull requests may request preview deployments. They run the same container image with ephemeral PostgreSQL/Redis instances.

### Database Operations

- **Migrations:** Always run `npm run db:migrate:deploy` during deployment. Never apply migrations manually with `prisma migrate deploy` outside of CI unless responding to an incident.
- **Seeds:** `npm run db:seed` is safe only in non-production environments. Production relies on targeted scripts for idempotent data fixes.
- **Backups:** PostgreSQL uses automated daily snapshots with a 30-day retention window. Test restores monthly to ensure recoverability.
- **Maintenance windows:** Index rebuilds and vacuum operations run automatically. Observe RDS performance metrics during heavy migration windows to avoid throttling.

## Runtime Operations

### Scaling

- **Horizontal scaling:** Scale API tasks based on CPU (60 percent) and memory (70 percent) thresholds or throughput metrics (`http_requests_total`). Workers scale off queue metrics (`bullmq_queue_jobs_waiting`).
- **Vertical scaling:** Increase instance size if latency grows even at low throughput. Track p95 latency; exceeding 250 ms sustained warrants investigation.
- **Rate limiting:** Redis-based rate limits protect sensitive endpoints. Tune limits by adjusting the configuration in `src/config/rate-limit.ts` (requires redeploy).

### Monitoring and Alerts

- **Metrics endpoint:** `/metrics` exposes Prometheus metrics. Scrape interval is 15 seconds in production. Key metrics:
  - `http_request_duration_seconds` buckets by method, route, status.
  - `http_requests_total{status="5xx"}` triggers an alert when above 1 percent for 5 minutes.
  - `bullmq_queue_jobs_waiting` and `bullmq_queue_jobs_failed` warn at > 100 waiting or > 5 failed jobs.
  - `prisma_pool_connections_active` helps detect database exhaustion.
- **Logs:** Pino outputs JSON to stdout. Log aggregation (Loki, Datadog) indexes fields such as `requestId`, `userId`, `module`, and `errorCode`. Create dashboards filtering by `errorCode` to spot bursts.
- **Tracing (optional):** If OpenTelemetry is enabled, traces emit to the configured collector. Ensure the collector URL is set via `OTEL_EXPORTER_OTLP_ENDPOINT`.

### Health Checks

- `GET /healthz`: Basic heartbeat. Failing for longer than 30 seconds instructs the orchestrator to restart the task.
- `GET /readyz`: Runs dependency checks (PostgreSQL, Redis). The endpoint must return 200 before the load balancer routes traffic.
- `GET /metrics`: Considered part of the readiness contract. If scraping fails, investigate immediately; alerts rely on this data.

## Incident Response

1. **Detection:** Alerts fire through PagerDuty or Slack Ops when latency, error rate, or queue depth crosses thresholds.
2. **Stabilize:** Decide whether to roll back, scale up, or disable a feature flag. Use the `maintenance` flag (see `src/shared/constants/feature-flags.ts`) for emergency shutdown of specific routes.
3. **Diagnose:** Pull logs for the affected `requestId`, inspect recent deploys, and check the Stripe status page if billing is impacted. Prisma logs can be enabled by setting `PRISMA_LOG_LEVEL=query` temporarily.
4. **Communicate:** Update the incident channel every 15 minutes. Document actions in the incident timeline.
5. **Recovery:** Once mitigated, capture a retro within 48 hours. File follow-up issues for automation gaps or missing runbooks.

### Common Playbooks

- **Database CPU spike:** Scale read replicas, throttle background jobs, or enable PG bouncer connection pooling. If a migration is running, evaluate cancellation.
- **Queue backlog:** Check worker pods. Restart stuck workers after verifying no jobs are mid-flight. Scaling workers is safe; jobs are idempotent.
- **Stripe webhook failures:** Inspect `bullmq_queue_jobs_failed` and replay events from the Stripe dashboard once the worker is healthy.
- **Email provider outage:** Switch to fallback SMTP credentials by flipping `EMAIL_PROVIDER=fallback` (environment-level flag) and redeploying.

## Security Operations

- **Key rotation:** JWT keys rotate every quarter. Generate new key pairs, store them in the secret manager, and redeploy. Keep the previous public key for 24 hours to let existing tokens expire gracefully.
- **Refresh token revocation:** Invoke the admin CLI (`npm run sessions:revoke -- --user <id>`) to revoke sessions during account takeover investigations.
- **Vulnerability management:** Dependabot PRs land weekly. Patch critical CVEs within 48 hours. Record mitigations in the security changelog.
- **Access controls:** Production database access is limited to the on-call SRE via short-lived credentials. Review IAM policies quarterly.

## Cost and Resource Tracking

- **Cloud spend:** Monitor compute, RDS, Redis, and Cloudinary usage monthly. Large cost swings often correlate with queue floods or misconfigured batch jobs.
- **Background job budgets:** Each BullMQ queue has target concurrency and max retries documented in `src/lib/queue/bull.config.ts`. Adjustments must consider cost impact (e.g., email providers charge per message).

## Disaster Recovery

- **Backups:** PostgreSQL automated snapshots nightly, point-in-time recovery (PITR) enabled. Redis uses daily RDB snapshots; losing Redis only impacts ephemeral data.
- **Restore test:** Quarterly fire drills restore the latest snapshot into a staging clone, run migrations, and execute smoke tests.
- **Region failure:** Active-active deployment is on the roadmap. For now, failover involves restoring backups into the secondary region and pointing DNS to the new cluster.

## Change Management

- Planned maintenance requires 48-hour notice in the status page and Slack. Include scope, risk, rollback plan, and owner.
- Emergency changes (e.g., hotfix) must still pass CI. Document the incident number in the commit message (`fix: hotfix login regression (#INC-123)`).
- Post-change validation includes verifying metrics, logs, and queue processing for 15 minutes after deployment. Freeze periods (launch weeks) require CTO approval for non-critical changes.

Keep this runbook close during on-call rotations. When you discover gaps, update the document as part of your remediation to keep the knowledge base current.

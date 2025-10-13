# Health API Reference

The health module exposes a single readiness endpoint that probes core dependencies (PostgreSQL and Redis) via the standard router → controller → repository stack. Use this document to align monitors and load balancers with the expected payloads and status codes.

## Quick Navigation

- [API Reference Index](./api/README.md)
- [Conventions](#conventions)
- [Endpoint Catalogue](#endpoint-catalogue)
- [Endpoint Details](#endpoint-details)
- [Integration Guidance](#integration-guidance)

## Conventions

- **Base path:** `/health`
- **Authentication:** Public; no bearer token or cookies required.
- **Content type:** Responses are JSON. Requests omit a body.
- **Caching:** Responses are real-time snapshots. Do not cache the result at the edge.
- **Status semantics:** When every dependency reports `status: "ok"`, the controller returns `200 OK`. Any dependency failure flips the HTTP status to `503 Service Unavailable`.

## Endpoint Catalogue

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Aggregate readiness check covering PostgreSQL and Redis. |

## Endpoint Details

### GET `/health`

Runs dependency checks in parallel (`Promise.all`) and returns the individual results alongside an overall status. The route is lightweight and safe for tight polling intervals.

- **Access:** Public
- **Headers:** None required
- **Body:** Empty

```http
GET /health HTTP/1.1
Host: api.sonderix.dev
```

#### Success Response

- **Status:** `200 OK`
- **Body:**

```json
{
  "status": "ok",
  "timestamp": "2025-10-12T22:30:45.123Z",
  "checks": [
    { "name": "database", "status": "ok" },
    { "name": "redis", "status": "ok" }
  ]
}
```

#### Degraded Response

- **Status:** `503 Service Unavailable`
- **Body:**

```json
{
  "status": "error",
  "timestamp": "2025-10-12T22:31:45.123Z",
  "checks": [
    { "name": "database", "status": "error", "error": "connection timed out" },
    { "name": "redis", "status": "ok" }
  ]
}
```

- **Notes:** Every failing dependency includes an `error` string captured from the thrown exception (or `Unknown error` when the failure is not an `Error` instance).

#### Error Handling

This endpoint does not rely on the shared `error.middleware.ts` pipeline. All responses conform to the shapes above; additional unexpected failures bubble to Express and surface as `500 Internal Server Error`.

---

## Integration Guidance

1. **Liveness checks:** Point container orchestrators (e.g., Kubernetes `readinessProbe`) at `GET /health` and require a `200` to admit traffic.
2. **Alerting:** Trigger alerts whenever the route returns `503` for multiple consecutive polls; the payload highlights which dependency failed.
3. **Diagnostics:** Log or surface the `error` field to operators for quick triage—values come directly from PostgreSQL or Redis drivers.

Refer to `tests/integration/health.test.ts` for executable specifications around failure handling.

# Admin API Reference

The admin module exposes authorized user management capabilities. It follows the shared router → controller → service layering; this document captures the HTTP contract for the `/admin/users` endpoint so client tooling can integrate without digging into controller logic.

## Quick Navigation

- [API Reference Index](./api/README.md)
- [Conventions](#conventions)
- [Endpoint Catalogue](#endpoint-catalogue)
- [Endpoint Details](#endpoint-details)

## Conventions

- **Base path:** Mounted at `/admin`; current surface includes `/admin/users`.
- **Content type:** JSON responses; the route is a `GET` so no request body is accepted.
- **Authentication:** Requires a valid bearer access token issued by the auth module.
- **Authorization:** `authorizationMiddleware(['ADMIN'])` enforces `role: ADMIN`; other roles receive a `403`.
- **Validation:** Query parameters pass through `validate.middleware.ts` using `admin.dto.ts`. Failures return a `400` with `code: VALIDATION_ERROR`.
- **CSRF:** `GET` requests bypass CSRF checks; state-changing admin routes must fetch `/auth/csrf-token` if added later.

### Error Envelope

Errors funnel through `error.middleware.ts` using the shared structure:

```json
{
  "message": "User-friendly text",
  "code": "ERROR_CODE"
}
```

Unexpected exceptions fall back to:

```json
{
  "message": "an unexpected error has occurred",
  "code": "UNEXPECTED_ERROR"
}
```

## Endpoint Catalogue

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/admin/users` | Bearer access token (ADMIN role) | Paginated directory of users. |

## Endpoint Details

### GET `/admin/users`

Fetches users with pagination, optional search, and sorting via Prisma. Returns raw `User` entities; client code must treat sensitive properties (e.g., `hashedPassword`) appropriately.

- **Headers:**
  - `Authorization: Bearer <access-token>`
  - `Accept: application/json` (recommended)
- **Cookies:** Refresh cookie is optional but often present; absence does not block access if the bearer token is valid.

| Query Param | Type | Required | Default | Notes |
| --- | --- | --- | --- | --- |
| `page` | integer | No | `1` | Coerced from string/array; must be positive. |
| `limit` | integer | No | `10` | Positive integer; controls page size. |
| `role` | enum | No | - | One of `ADMIN` or `MEMBER`. |
| `search` | string | No | - | Case-insensitive match against `name` or `email`. |
| `sortBy` | enum | No | - | Allowed: `name`, `email`, `role`, `createdAt`. |
| `sortOrder` | enum | No | `desc` | Allowed: `asc`, `desc`. |

```http
GET /admin/users?page=2&limit=20&role=MEMBER&search=sonder HTTP/1.1
Authorization: Bearer <jwt-access-token>
Accept: application/json
```

#### Success Response

- **Status:** `200 OK`
- **Body:**

```json
{
  "data": [
    {
      "id": "ckzl2x9g40001s7m3bhy8d9lk",
      "name": "Avery Sonder",
      "email": "avery@example.com",
      "avatarUrl": null,
      "hashedPassword": "$argon2id$v=19$m=65536,t=3,p=1$...",
      "emailVerified": "2025-10-10T18:21:43.123Z",
      "role": "MEMBER",
      "createdAt": "2025-10-10T18:21:43.123Z",
      "updatedAt": "2025-10-12T20:04:55.456Z",
      "stripeCustomerId": null
    }
  ],
  "pagination": {
    "totalUsers": 37,
    "totalPages": 2,
    "currentPage": 2,
    "limit": 20
  }
}
```

- **Data shape:** Mirrors the Prisma `User` model with hashed credentials intact. Downstream systems should never expose these fields publicly.
- **Service behavior:** `admin.service.ts` normalizes the query, invokes `fetchUsers` in the repository, computes pagination metadata (`totalPages`, etc.), and returns the combined payload.

#### Error Responses

| HTTP Status | Code | Message | When |
| --- | --- | --- | --- |
| `400` | `VALIDATION_ERROR` | `Validation error: ...` | Query parameters fail schema coercion (e.g., `limit=0`). |
| `401` | `UNAUTHORIZED` | `Authentication is required to access this resource.` | Request lacks both bearer token and refresh cookie. |
| `401` | `ACCESS_TOKEN_MISSING_BUT_REFRESH_PRESENT` | `Access token is missing. A refresh token is present, please refresh your session.` | Cookie supplied without `Authorization` header. |
| `401` | `TOKEN_EXPIRED` | `The authentication token has expired.` | JWT is expired. |
| `401` | `INVALID_TOKEN` | `The authentication token is invalid.` | JWT signature or claims invalid. |
| `401` | `SESSION_NOT_FOUND` | `Session not found.` | Access token references a session not cached/invalidated. |
| `403` | `FORBIDDEN` | `Access to this resource is forbidden.` | Authenticated user lacks the `ADMIN` role. |
| `500` | `UNEXPECTED_ERROR` | `an unexpected error has occurred` | Prisma lookup or cache failure. |

---

Pair this reference with `tests/e2e/admin.flow.test.ts` to verify that new clients respect authorization rules and query semantics.

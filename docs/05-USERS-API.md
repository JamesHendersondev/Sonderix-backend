# Users API Reference

The Sonderix users module (router -> controller -> service) handles authenticated profile retrieval, profile updates, and avatar management. This document maps every HTTP surface so client implementations can integrate without re-reading controller logic.

## Quick Navigation

- [API Reference Index](./api/README.md)
- [Conventions](#conventions)
- [Endpoint Catalogue](#endpoint-catalogue)
- [Endpoint Details](#endpoint-details)
- [Flow Summary](#flow-summary)

## Conventions

- **Base path:** `/` (all paths below are relative to the application root).
- **Authentication:** Every route is wrapped in `auth.middleware` and requires `Authorization: Bearer <access-token>` plus an active session in the auth cache.
- **Content type:** Submit JSON bodies with `Content-Type: application/json`.
- **CSRF protection:** Non-GET requests require the `_csrf` cookie and matching `X-CSRF-Token` header from `/auth/csrf-token`. The middleware rejects authenticated requests without both pieces.
- **Validation:** Payloads pass through `validate.middleware`. Zod failures surface as `400` with `message: "Validation error: <details>"` and `code: VALIDATION_ERROR`.

### Error Envelope

Operational errors bubble through `error.middleware` into:

```json
{
  "message": "Human readable explanation",
  "code": "ERROR_CODE"
}
```

Unexpected exceptions resolve to:

```json
{
  "message": "an unexpected error has occurred",
  "code": "UNEXPECTED_ERROR"
}
```

## Endpoint Catalogue

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/me` | Bearer access token | Fetch the authenticated user profile. |
| `PATCH` | `/me` | Bearer + CSRF | Update mutable profile fields (currently only `name`). |
| `POST` | `/me/avatar-upload-url` | Bearer + CSRF | Generate Cloudinary direct-upload parameters for an avatar. |
| `POST` | `/me/avatar` | Bearer + CSRF | Confirm a Cloudinary upload and persist the avatar URL. |

## Endpoint Details

### GET `/me`

Returns the sanitized profile for the authenticated session.

- **Access:** Requires `authMiddleware`
- **Headers:** `Authorization: Bearer <access-token>`
- **Body:** Empty

```http
GET /me HTTP/1.1
Authorization: Bearer <jwt-access-token>
```

#### Success Response

- **Status:** `200 OK`
- **Body:**

```json
{
  "message": "User data retrieved successfully",
  "user": {
    "id": "usr_123456789",
    "email": "avery@example.com",
    "name": "Avery Sonder",
    "role": "USER",
    "emailVerified": true,
    "avatarUrl": "https://res.cloudinary.com/mock/image/upload/v12345/user_avatars/mock-public-id.png"
  }
}
```

#### Error Responses

| HTTP Status | Code | Message | When |
| --- | --- | --- | --- |
| `401` | `UNAUTHORIZED` | `Authentication is required to access this resource.` | No bearer token and no refresh cookie supplied. |
| `401` | `ACCESS_TOKEN_MISSING_BUT_REFRESH_PRESENT` | `Access token is missing. A refresh token is present, please refresh your session.` | Refresh cookie set without an Authorization header. |
| `401` | `INVALID_TOKEN` | `The authentication token is invalid.` | JWT fails signature or audience checks. |
| `401` | `TOKEN_EXPIRED` | `The authentication token has expired.` | JWT is structurally valid but past expiry. |
| `401` | `SESSION_NOT_FOUND` | `Session not found.` | Cached session referenced by the token no longer exists. |
| `500` | `UNEXPECTED_ERROR` | `an unexpected error has occurred` | Downstream failure fetching the profile. |

---

### PATCH `/me`

Updates mutable profile attributes. Currently only `name` is accepted.

- **Access:** Requires `authMiddleware`
- **Headers:** `Authorization: Bearer <access-token>`, `X-CSRF-Token: <token>`, `_csrf` cookie

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `name` | string | Optional | Minimum 2 characters. Arrays are coerced to the first element. At least one field must be provided. |

```http
PATCH /me HTTP/1.1
Authorization: Bearer <jwt-access-token>
X-CSRF-Token: <csrf-token>
Cookie: _csrf=<csrf-cookie>
Content-Type: application/json

{
  "name": "Morgan Sonder"
}
```

#### Success Response

- **Status:** `200 OK`
- **Body:**

```json
{
  "message": "User name Updated successfully",
  "user": {
    "id": "usr_123456789",
    "email": "avery@example.com",
    "name": "Morgan Sonder",
    "role": "USER",
    "emailVerified": true,
    "avatarUrl": null
  }
}
```

#### Error Responses

| HTTP Status | Code | Message | When |
| --- | --- | --- | --- |
| `400` | `VALIDATION_ERROR` | `Validation error: Name must be at least 2 characters` | `name` shorter than 2 characters. |
| `400` | `VALIDATION_ERROR` | `Validation error: At least one field must be provided for update. Available fields: name` | Empty or entirely undefined body. |
| `401` | `UNAUTHORIZED` | `Authentication is required to access this resource.` | Missing bearer token and refresh cookie. |
| `401` | `ACCESS_TOKEN_MISSING_BUT_REFRESH_PRESENT` | `Access token is missing. A refresh token is present, please refresh your session.` | Cookie present without Authorization header. |
| `401` | `INVALID_TOKEN` / `TOKEN_EXPIRED` / `SESSION_NOT_FOUND` | As above | Token invalid, expired, or session evicted. |
| `403` | `INVALID_CSRF_TOKEN` | `CSRF token is invalid.` | `X-CSRF-Token` header missing or mismatched with `_csrf` cookie. |
| `500` | `UNEXPECTED_ERROR` | `an unexpected error has occurred` | Downstream persistence failure. |

---

### POST `/me/avatar-upload-url`

Generates Cloudinary direct-upload parameters so clients can upload avatars without routing files through the API.

- **Access:** Requires `authMiddleware`
- **Headers:** `Authorization: Bearer <access-token>`, `X-CSRF-Token: <token>`, `_csrf` cookie

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `contentType` | enum | Yes | Must be one of `image/jpeg`, `image/jpg`, or `image/png`. |
| `fileSize` | integer | Yes | File size in bytes; must be <= 5,242,880 (5 MB). |

```http
POST /me/avatar-upload-url HTTP/1.1
Authorization: Bearer <jwt-access-token>
X-CSRF-Token: <csrf-token>
Cookie: _csrf=<csrf-cookie>
Content-Type: application/json

{
  "contentType": "image/png",
  "fileSize": 1449272
}
```

#### Success Response

- **Status:** `200 OK`
- **Body:**

```json
{
  "signature": "mock-signature",
  "timestamp": 1760000000,
  "apiKey": "mock-api-key",
  "publicId": "user_avatars/mock-public-id",
  "folder": "user_avatars",
  "allowedFormats": ["png", "jpg", "jpeg"]
}
```

Use the payload with Cloudinary's unsigned upload widget or direct API to upload the avatar. The issued `publicId` is namespaced per user.

#### Error Responses

| HTTP Status | Code | Message | When |
| --- | --- | --- | --- |
| `400` | `VALIDATION_ERROR` | `Validation error: <details>` | Body fails Zod parsing (invalid MIME type, missing fields, non-numeric size). |
| `400` | `INVALID_IMAGE_FORMAT` | `Invalid image format. Only PNG, JPG, or JPEG files are allowed.` | `contentType` or file extension outside the allow list. |
| `400` | `FILE_TOO_LARGE` | `Uploaded file exceeds the maximum size of 5MB.` | Reported file size above 5 MB. |
| `401` | `UNAUTHORIZED` / `ACCESS_TOKEN_MISSING_BUT_REFRESH_PRESENT` / `INVALID_TOKEN` / `TOKEN_EXPIRED` / `SESSION_NOT_FOUND` | As above | Authentication or session issues. |
| `403` | `INVALID_CSRF_TOKEN` | `CSRF token is invalid.` | Missing or mismatched `X-CSRF-Token` header or `_csrf` cookie. |
| `500` | `UNEXPECTED_ERROR` | `an unexpected error has occurred` | Cloudinary signing failure or other unexpected error. |

---

### POST `/me/avatar`

Confirms a Cloudinary upload using the callback payload, verifies the signature, and persists the resulting avatar URL on the user record. Any invalid upload is rejected and, when necessary, the asset is deleted.

- **Access:** Requires `authMiddleware`
- **Headers:** `Authorization: Bearer <access-token>`, `X-CSRF-Token: <token>`, `_csrf` cookie

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `public_id` | string | Yes | Cloudinary public identifier returned by the upload. |
| `version` | integer | Yes | Cloudinary version number for the asset. |
| `signature` | string | Yes | Cloudinary signature from the upload response. |
| `bytes` | integer | Yes | Upload size in bytes; must be positive. |
| `secure_url` | string | Yes | HTTPS URL to the uploaded asset. |
| `asset_id` | string | Optional | Verified against Cloudinary asset metadata when provided. |
| `resource_type` | string | Optional | Passed through for observability. |
| `format` | string | Optional | Validated against allowed formats. |
| other fields | any | Optional | Additional Cloudinary metadata is accepted and ignored. |

```http
POST /me/avatar HTTP/1.1
Authorization: Bearer <jwt-access-token>
X-CSRF-Token: <csrf-token>
Cookie: _csrf=<csrf-cookie>
Content-Type: application/json

{
  "public_id": "user_avatars/mock-public-id",
  "version": 12345,
  "signature": "mock-cloudinary-signature",
  "bytes": 1449272,
  "secure_url": "https://res.cloudinary.com/mock/image/upload/v12345/user_avatars/mock-public-id.png",
  "asset_id": "mock-asset-id",
  "format": "png"
}
```

#### Success Response

- **Status:** `200 OK`
- **Body:**

```json
{
  "id": "usr_123456789",
  "email": "avery@example.com",
  "name": "Morgan Sonder",
  "role": "USER",
  "emailVerified": true,
  "avatarUrl": "https://res.cloudinary.com/mock/image/upload/v12345/user_avatars/mock-public-id.png"
}
```

#### Error Responses

| HTTP Status | Code | Message | When |
| --- | --- | --- | --- |
| `400` | `VALIDATION_ERROR` | `Validation error: <details>` | Payload missing required fields or fails preprocessing. |
| `400` | `BAD_REQUEST` | `Invalid upload signature.` | `verifyUploadResponse` cannot reproduce the Cloudinary signature. |
| `400` | `BAD_REQUEST` | `Upload verification failed.` | Cloudinary asset metadata mismatch (version or asset id). |
| `400` | `INVALID_IMAGE_FORMAT` | `Invalid image format. Only PNG, JPG, or JPEG files are allowed.` | Cloudinary response reports a format outside the allow list. |
| `413` | `FILE_TOO_LARGE` | `File exceeds the 5MB size limit.` | Cloudinary asset size exceeds `MAX_AVATAR_SIZE_BYTES`. The asset is deleted as part of the failure path. |
| `401` | `UNAUTHORIZED` / `ACCESS_TOKEN_MISSING_BUT_REFRESH_PRESENT` / `INVALID_TOKEN` / `TOKEN_EXPIRED` / `SESSION_NOT_FOUND` | As above | Authentication or session invalid. |
| `403` | `INVALID_CSRF_TOKEN` | `CSRF token is invalid.` | Missing or mismatched CSRF tuple. |
| `500` | `UNEXPECTED_ERROR` | `an unexpected error has occurred` | Failure fetching or updating user data, or Cloudinary API issues. |

---

## Flow Summary

1. **Profile fetch:** Call `GET /me` to hydrate the client with the latest profile snapshot.
2. **Profile update:** Send `PATCH /me` with the new `name`, including the CSRF tuple, to persist profile changes.
3. **Avatar upload:** Request parameters from `POST /me/avatar-upload-url`, upload directly to Cloudinary, then confirm with `POST /me/avatar`. Invalid uploads are rejected and, when required, the asset is destroyed.

Use the integration tests in `tests/e2e/users.flow.test.ts` as executable documentation when extending this surface.




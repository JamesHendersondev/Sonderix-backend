# Frontend Integration Guide

This guide explains how to consume the Sonderix API from a frontend client (React, Vue, Mobile).

## 1. Base Configuration

- **Base URL:** `http://localhost:3000/api/v1` (Dev) or `https://api.sonderix.com/api/v1` (Prod).
- **CORS:** The backend is configured to accept requests from `http://localhost:3001` by default. Ensure your frontend runs on this port or update `CORS_ORIGIN` in `.env`.

## 2. Authentication Flow

We use a **Hybrid Token Strategy**:

1.  **Access Token (JWT):** Short-lived (10m). Sent in the `Authorization` header.
2.  **Refresh Token (Opaque):** Long-lived (30d). Sent in an **HttpOnly Cookie**.

### How to make an Authenticated Request

You must attach the Access Token to every request requiring auth.

```javascript
const response = await fetch('http://localhost:3000/api/v1/users/me', {
  method: 'GET',
  headers: {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${accessToken}`, // <--- Critical
  },
});
```

### Handling 401 (Token Expiry)

If you receive `E-AUTH.TOKEN_EXPIRED` (401), you must attempt to refresh the session transparently.

**Pseudo-code for an Axios Interceptor:**

```javascript
axios.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // If 401 and we haven't retried yet
    if (error.response.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        // 1. Call Refresh Endpoint (Cookie is sent automatically)
        const { data } = await axios.post('/auth/refresh');

        // 2. Update Access Token
        const newAccessToken = data.data.accessToken;
        setGlobalAccessToken(newAccessToken);

        // 3. Retry Original Request
        originalRequest.headers['Authorization'] = `Bearer ${newAccessToken}`;
        return axios(originalRequest);
      } catch (refreshError) {
        // Refresh failed (Session expired) -> Redirect to Login
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);
```

## 3. Error Handling

Do not rely on HTTP Status codes alone. Parse the JSON body.

**Standard Error Shape:**

```typescript
interface ApiError {
  code: string; // e.g., "E-AUTH.INVALID_PASSWORD"
  message: string; // "The password provided is incorrect."
  statusCode: number;
}
```

**Recommended UI Logic:**

- **Validation Errors (`400`):** Use the `message` to show a toast or form error.
- **Auth Errors (`401`):** Trigger the refresh flow.
- **Permission Errors (`403`):** Show a "Upgrade Plan" modal or "Access Denied" page.

## 4. CSRF Protection

For mutation requests (`POST`, `PUT`, `DELETE`, `PATCH`) that rely _solely_ on cookies (rare in this API, but used for `auth/refresh`), you may need a CSRF token.

1.  Call `GET /auth/csrf-token`.
2.  Read the `csrfToken` from the response body (`data.csrfToken`).
3.  Include it in the headers of your mutation request: `X-CSRF-Token: <token>`.

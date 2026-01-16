# Testing Architecture

We use **Vitest** for testing. To keep tests clean and readable, we have built several custom helpers.

## 1. Response Validator (`validateResponse`)

**Location:** `tests/utils/responseValidate.ts`

Never manually assert `res.status` or `res.body.message`. Use this wrapper. It ensures the response matches the exact schema defined in our DTOs for that specific success/error code.

**Usage:**

```typescript
import validateResponse from 'tests/utils/responseValidate';

const res = await request(app).post('/auth/login').send(...);

// ✅ Good: Checks status, code, message, AND data shape (Zod)
validateResponse(res, 'S-AUTH.LOGIN_SUCCESS');

// ✅ Good: Checks for specific error
validateResponse(res, 'E-AUTH.INVALID_PASSWORD');
```

## 2. Auth Helper (`createTestAccount`)

**Location:** `tests/helpers/auth.helper.ts`

Creates a fully registered, verified, and logged-in user in the test database. It returns everything you need to make authenticated requests.

**Usage:**

```typescript
import createTestAccount from 'tests/helpers/auth.helper';

// 1. Create a standard member
const user = await createTestAccount();

// 2. Create an admin
const admin = await createTestAccount('ADMIN');

// 3. Make a request
await request(app)
  .get('/users/me')
  .set('Authorization', `Bearer ${user.accessToken}`) // Access Token
  .set('Cookie', user.refreshTokenCookie); // Cookies
```

## 3. Email Queue Helper (`getToken`)

**Location:** `tests/utils/emailQueue.utils.ts`

Since we don't send real emails in tests, we inspect the Redis `emailQueue`. This helper extracts verification tokens directly from the queued jobs.

**Usage:**

```typescript
import getToken from 'tests/utils/emailQueue.utils';

// Get the token sent to 'bob@test.com' for the 'send-verification-email' job
const token = await getToken('bob@test.com', 'send-verification-email');

// Use it to verify
await request(app).get('/auth/verify-email').query({ token });
```

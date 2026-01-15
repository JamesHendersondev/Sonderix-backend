# Tutorial: Making Your First API Request

In this tutorial, you will register a new user, log in to get an access token, and use that token to fetch your profile.

**Prerequisites:** Ensure the server is running (`npm run dev`).

## Step 1: Register a User

Open your terminal or Postman and send a `POST` request to create an account.

**Request:**

```bash
curl -X POST http://localhost:3000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "jane.doe@example.com",
    "password": "StrongPassword123!",
    "name": "Jane Doe"
  }'
```

**Response (201 Created):**
You should receive a JSON response confirming registration. Note that `isEmailVerified` is `false`.

## Step 2: Log In

Now, exchange your credentials for an Access Token.

**Request:**

```bash
curl -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "jane.doe@example.com",
    "password": "StrongPassword123!"
  }'
```

**Response (200 OK):**

```json
{
  "code": "LOGIN_SUCCESSFUL",
  "message": "User logged in successfully.",
  "data": {
    "tfaRequired": false,
    "accessToken": "eyJhbGciOiJSUzI1NiIs..."
  }
}
```

**Copy the `accessToken` string.** You will need it for the next step.

## Step 3: Access a Protected Route

Use the token to access the `/users/me` endpoint, which requires authentication.

**Request:**
Replace `<YOUR_TOKEN>` with the string you copied.

```bash
curl -X GET http://localhost:3000/api/v1/users/me \
  -H "Authorization: Bearer <YOUR_TOKEN>"
```

**Response (200 OK):**
You will see your user profile data!

```json
{
  "code": "USER_PROFILE_RETRIEVED",
  "message": "User profile data retrieved successfully.",
  "data": {
    "user": {
      "id": "cm...",
      "email": "jane.doe@example.com",
      "name": "Jane Doe",
      "role": "MEMBER",
      "emailVerified": null,
      "avatarUrl": null
    }
  }
}
```

**🎉 Success!** You have successfully interacted with the Sonderix API.

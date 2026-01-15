# API Success Codes

This document catalogs the standard success codes returned by the API.
Frontend applications should use the `code` field to determine how to handle the response (e.g., show a specific toast message or redirect), rather than parsing the English `message`.

## Authentication (`S-AUTH.*`)

| Code                             | Status | Meaning                                   | Data Payload                       |
| :------------------------------- | :----: | :---------------------------------------- | :--------------------------------- |
| `USER_REGISTERED_SUCCESSFULLY`   |  201   | Account created. Email verification sent. | `{ email, role, isEmailVerified }` |
| `EMAIL_VERIFIED_SUCCESSFULLY`    |  200   | Token validated. User can login.          | -                                  |
| `LOGIN_SUCCESSFUL`               |  200   | Credentials valid. Session started.       | `{ accessToken }`                  |
| `LOGIN_TFA_REQUIRED`             |  200   | Password valid, but 2FA enabled.          | `{ challengeToken }`               |
| `TFA_VERIFICATION_SUCCESSFUL`    |  200   | 2FA Code valid. Session started.          | `{ accessToken }`                  |
| `SESSION_REFRESHED_SUCCESSFULLY` |  200   | Refresh token rotated.                    | `{ accessToken }`                  |
| `LOGOUT_SUCCESSFUL`              |  200   | Cookies cleared. Session removed.         | -                                  |
| `PASSWORD_RESET_LINK_SENT`       |  200   | Reset email queued (if user exists).      | -                                  |
| `PASSWORD_RESET_SUCCESSFUL`      |  200   | Password changed.                         | -                                  |
| `MAGIC_LINK_SENT`                |  200   | Passwordless link queued.                 | -                                  |
| `CSRF_TOKEN_FETCHED`             |  200   | CSRF token retrieved.                     | `{ csrfToken }`                    |
| `USER_SESSIONS_FETCHED`          |  200   | Active sessions listed.                   | `{ sessions: [...] }`              |
| `SESSION_REVOKED_SUCCESSFULLY`   |  200   | Specific session killed.                  | -                                  |
| `ALL_OTHER_SESSIONS_REVOKED`     |  200   | "Panic button" activated.                 | -                                  |

## User Profile (`S-USERS.*`)

| Code                             | Status | Meaning                         | Data Payload                   |
| :------------------------------- | :----: | :------------------------------ | :----------------------------- |
| `USER_PROFILE_RETRIEVED`         |  200   | Profile fetch success.          | `{ user: { id, email, ... } }` |
| `USER_PROFILE_UPDATED`           |  200   | Profile update success.         | `{ user: { ... } }`            |
| `AVATAR_UPLOAD_URL_GENERATED`    |  200   | Presigned URL created.          | `{ url, fields }`              |
| `AVATAR_UPLOAD_CONFIRMED`        |  200   | Avatar saved to DB.             | `{ user: { avatarUrl } }`      |
| `EMAIL_CHANGE_VERIFICATION_SENT` |  200   | Confirmation sent to new email. | -                              |
| `PASSWORD_UPDATED_SUCCESSFULLY`  |  200   | Password changed (logged in).   | -                              |

## Billing (`S-BILLING.*`)

| Code                             | Status | Meaning                      | Data Payload |
| :------------------------------- | :----: | :--------------------------- | :----------- |
| `CHECKOUT_URL_GENERATED`         |  200   | Stripe session created.      | `{ url }`    |
| `WEBHOOK_PROCESSED_SUCCESSFULLY` |  200   | Stripe event handled.        | -            |
| `PRO_FEATURE_ACCESS_GRANTED`     |  200   | User has valid subscription. | -            |

## Admin (`S-ADMIN.*`)

| Code                         | Status | Meaning                 | Data Payload                   |
| :--------------------------- | :----: | :---------------------- | :----------------------------- |
| `USERS_FETCHED_SUCCESSFULLY` |  200   | List retrieved.         | `{ data: User[], pagination }` |
| `USER_DETAILS_RETRIEVED`     |  200   | Single user fetched.    | `{ user }`                     |
| `USER_UPDATED_SUCCESSFULLY`  |  200   | User modified by admin. | `{ user }`                     |
| `USER_UNLOCKED_SUCCESSFULLY` |  200   | Lock removed.           | -                              |
| `USER_VERIFIED_SUCCESSFULLY` |  200   | Manual verification.    | -                              |
| `USER_DELETED_SUCCESSFULLY`  |  200   | User removed.           | -                              |

## Two-Factor Auth (`S-TFA.*`)

| Code                        | Status | Meaning            | Data Payload                     |
| :-------------------------- | :----: | :----------------- | :------------------------------- |
| `TFA_SETUP_INITIATED`       |  200   | QR code generated. | `{ qrCodeURL, manualEntryCode }` |
| `TFA_ENABLED_SUCCESSFULLY`  |  200   | 2FA activated.     | `{ recoveryCodes }`              |
| `TFA_DISABLED_SUCCESSFULLY` |  200   | 2FA deactivated.   | -                                |

## Health (`S-HEALTH.*`)

| Code                  | Status | Meaning           | Data Payload               |
| :-------------------- | :----: | :---------------- | :------------------------- |
| `HEALTH_CHECK_OK`     |  200   | System healthy.   | `{ status: 'ok', ... }`    |
| `HEALTH_CHECK_NOT_OK` |  503   | System unhealthy. | `{ status: 'error', ... }` |

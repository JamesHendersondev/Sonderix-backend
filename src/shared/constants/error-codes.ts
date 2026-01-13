const ErrorCodes = {
  /**
   * GENERAL ERRORS
   */
  GENERAL: {
    BAD_REQUEST: {
      code: 'BAD_REQUEST',
      statusCode: 400,
      message: 'The request is malformed or contains invalid data.',
    },
    UNAUTHORIZED: {
      code: 'UNAUTHORIZED',
      statusCode: 401,
      message: 'Authentication is required to access this resource.',
    },
    FORBIDDEN: {
      code: 'FORBIDDEN',
      statusCode: 403,
      message: 'Access to this resource is forbidden.',
    },
    NOT_FOUND: {
      code: 'NOT_FOUND',
      statusCode: 404,
      message: 'The requested resource was not found.',
    },
    CONFLICT: {
      code: 'CONFLICT',
      statusCode: 409,
      message: 'The request conflicts with the current state of the resource.',
    },
    INTERNAL_SERVER_ERROR: {
      code: 'INTERNAL_SERVER_ERROR',
      statusCode: 500,
      message: 'An internal server error occurred.',
    },
    UNEXPECTED_ERROR: {
      code: 'UNEXPECTED_ERROR',
      statusCode: 500,
      message: 'An unexpected error occurred while processing the request.',
    },
    RATE_LIMIT_EXCEEDED: {
      code: 'RATE_LIMIT_EXCEEDED',
      statusCode: 429,
      message: 'Too many requests. Please try again in a few minutes.',
    },
    GATEWAY_TIMEOUT: {
      code: 'GATEWAY_TIMEOUT',
      statusCode: 504,
      message: 'Request timeout - the server took too long to respond.',
    },
  },

  /**
   * AUTHENTICATION ERRORS
   */
  AUTH: {
    SESSION_ID_REQUIRED: {
      code: 'SESSION_ID_REQUIRED',
      statusCode: 400,
      message: 'Session ID is required in the request parameters.',
    },

    AUTHENTICATOR_NOT_FOUND: {
      code: 'AUTHENTICATOR_NOT_FOUND',
      statusCode: 404,
      message: 'No authenticator found for this user.',
    },
    TFA_ALREADY_ENABLED: {
      code: 'TFA_ALREADY_ENABLED',
      statusCode: 409,
      message: 'Two-factor authentication is already enabled for this account.',
    },
    AUTHENTICATOR_ALREADY_EXISTS: {
      code: 'AUTHENTICATOR_ALREADY_EXISTS',
      statusCode: 409,
      message: 'An active authenticator already exists for this user.',
    },
    INVALID_PASSWORD: {
      code: 'INVALID_PASSWORD',
      statusCode: 401,
      message: 'The password provided is incorrect.',
    },
    PASSWORD_NOT_SET: {
      code: 'PASSWORD_NOT_SET',
      statusCode: 400,
      message:
        'This account does not have a password set. Please sign in with your identity provider.',
    },
    INVALID_TOKEN: {
      code: 'INVALID_TOKEN',
      statusCode: 401,
      message: 'The authentication token is invalid.',
    },
    TOKEN_EXPIRED: {
      code: 'TOKEN_EXPIRED',
      statusCode: 401,
      message: 'The authentication token has expired.',
    },
    REFRESH_TOKEN_NOT_FOUND: {
      code: 'REFRESH_TOKEN_NOT_FOUND',
      statusCode: 401,
      message: 'Refresh token not found or does not match any session.',
    },
    REFRESH_TOKEN_EXPIRED: {
      code: 'REFRESH_TOKEN_EXPIRED',
      statusCode: 401,
      message: 'Refresh token has expired.',
    },
    SESSION_NOT_FOUND: {
      code: 'SESSION_NOT_FOUND',
      statusCode: 401,
      message: 'Session not found.',
    },
    ACCESS_TOKEN_MISSING_BUT_REFRESH_PRESENT: {
      code: 'ACCESS_TOKEN_MISSING_BUT_REFRESH_PRESENT',
      statusCode: 401,
      message:
        'Access token is missing. A refresh token is present, please refresh your session.',
    },
    INVALID_OTP: {
      code: 'INVALID_OTP',
      statusCode: 401,
      message: 'The one-time password is invalid or expired.',
    },
    EMAIL_NOT_VERIFIED: {
      code: 'EMAIL_NOT_VERIFIED',
      statusCode: 403,
      message: 'Email verification is required.',
    },
    EMAIL_ALREADY_VERIFIED: {
      code: 'EMAIL_ALREADY_VERIFIED',
      statusCode: 409,
      message: 'Email has already been verified.',
    },

    INVALID_VERIFICATION_TOKEN: {
      code: 'INVALID_VERIFICATION_TOKEN',
      statusCode: 401,
      message:
        'The verification token is invalid, expired, or has already been used.',
    },
    VERIFICATION_TOKEN_EXPIRED: {
      code: 'VERIFICATION_TOKEN_EXPIRED',
      statusCode: 401,
      message: 'The verification token has expired.',
    },
    PASSWORD_RESET_SENT: {
      code: 'PASSWORD_RESET_SENT',
      statusCode: 200,
      message:
        'If an account with that email exists, a password reset link has been sent.',
    },
    TEMPORARY_LOCK: {
      code: 'TEMPORARY_LOCK',
      statusCode: 423,
      message:
        'Your account has been temporarily locked due to multiple failed login attempts. ' +
        'If you have 2FA enabled, you can use it to regain access immediately. ' +
        'Otherwise, please wait 10 minutes before trying again.',
    },

    FULL_VERIFICATION_REQUIRED: {
      code: 'FULL_VERIFICATION_REQUIRED',
      statusCode: 423,
      message: `
    Your account has been locked due to multiple failed login attempts or suspicious activity.
    To regain access, please click the confirmation link we sent to your email,
    or if you have 2FA enabled, use your TOTP code.
  `,
    },
    PASSWORD_RESET_REQUIRED: {
      code: 'PASSWORD_RESET_REQUIRED',
      statusCode: 403,
      message:
        'Password reset is required to continue. Please reset your password to regain full account access.',
    },
    ACCOUNT_LOCK_STATUS_CHECK: {
      code: 'ACCOUNT_LOCK_STATUS_CHECK',
      statusCode: 200,
      message:
        'If your account had been locked, a verification link would have been sent to your registered email.',
    },
  },

  /**
   * USER MANAGEMENT ERRORS
   */
  USER: {
    USER_NOT_FOUND: {
      code: 'USER_NOT_FOUND',
      statusCode: 404,
      message: 'User not found.',
    },
    USER_ALREADY_EXISTS: {
      code: 'USER_ALREADY_EXISTS',
      statusCode: 409,
      message: 'A user with this identifier already exists.',
    },
    NEW_EMAIL_NOT_FOUND: {
      code: 'NEW_EMAIL_NOT_FOUND',
      statusCode: 404,
      message: 'The new email provided for update was not found.',
    },
    AVATAR_INVALID_UPLOAD_SIGNATURE: {
      code: 'INVALID_UPLOAD_SIGNATURE',
      statusCode: 400,
      message: 'Invalid upload signature.',
    },
    AVATAR_UPLOAD_VERIFICATION_FAILED: {
      code: 'UPLOAD_VERIFICATION_FAILED',
      statusCode: 400,
      message: 'Upload verification failed.',
    },
    AVATAR_FILE_TOO_LARGE: {
      code: 'FILE_TOO_LARGE',
      statusCode: 413,
      message: 'File exceeds the 5MB size limit.',
    },
  },

  /**
   * ADMIN ERRORS
   */
  ADMIN: {
    CANNOT_REMOVE_LAST_ADMIN: {
      code: 'CANNOT_REMOVE_LAST_ADMIN',
      statusCode: 403,
      message:
        'Cannot remove the last administrator. Promote another user first.',
    },
  },

  /**
   * VALIDATION ERRORS
   */
  VALIDATION: {
    INVALID_CSRF_TOKEN: {
      code: 'INVALID_CSRF_TOKEN',
      statusCode: 403,
      message: 'CSRF token is invalid.',
    },
    VALIDATION_ERROR: {
      code: 'VALIDATION_ERROR',
      statusCode: 400,
      message: 'Validation failed for the provided data.',
    },
    INVALID_WEBHOOK_SIGNATURE: {
      code: 'INVALID_WEBHOOK_SIGNATURE',
      statusCode: 400,
      message: 'Invalid webhook signature.',
    },
    INVALID_ENCRYPTED_INPUT: {
      code: 'INVALID_ENCRYPTED_INPUT',
      statusCode: 400,
      message: 'Invalid encrypted input format.',
    },
    INVALID_IMAGE_FORMAT: {
      code: 'INVALID_IMAGE_FORMAT',
      statusCode: 400,
      message:
        'Invalid image format. Only PNG, JPG, or JPEG files are allowed.',
    },
    FILE_TOO_LARGE: {
      code: 'FILE_TOO_LARGE',
      statusCode: 400,
      message: 'Uploaded file exceeds the maximum size of 5MB.',
    },
  },

  /**
   * SUBSCRIPTION & BILLING ERRORS
   */
  BILLING: {
    INSUFFICIENT_SUBSCRIPTION: {
      code: 'INSUFFICIENT_SUBSCRIPTION',
      statusCode: 403,
      message: 'Your subscription plan does not include this feature.',
    },
    SUBSCRIPTION_EXPIRED: {
      code: 'SUBSCRIPTION_EXPIRED',
      statusCode: 403,
      message: 'Your subscription has expired.',
    },
    SUBSCRIPTION_ALREADY_ACTIVE: {
      code: 'SUBSCRIPTION_ALREADY_ACTIVE',
      statusCode: 409,
      message: 'You already have an active subscription.',
    },
    CHECKOUT_SESSION_FAILED: {
      code: 'CHECKOUT_SESSION_FAILED',
      statusCode: 500,
      message: 'Failed to create a Stripe Checkout session.',
    },
    CANNOT_CHECKOUT_FREE_PLAN: {
      code: 'CANNOT_CHECKOUT_FREE_PLAN',
      statusCode: 400,
      message: 'Checkout sessions cannot be created for free plans.',
    },
  },
};

export default ErrorCodes;

type ErrorModule = keyof typeof ErrorCodes;
type ErrorCode<T extends ErrorModule> = keyof (typeof ErrorCodes)[T];
export type ErrorPath = {
  [M in ErrorModule]: `E-${M}.${ErrorCode<M> & string}`;
}[ErrorModule];

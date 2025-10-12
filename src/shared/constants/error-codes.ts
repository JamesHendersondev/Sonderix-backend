const ErrorCodes = {
  /**
   * GENERAL ERRORS
   * Generic errors that can occur across different parts of the application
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
    METHOD_NOT_ALLOWED: {
      code: 'METHOD_NOT_ALLOWED',
      statusCode: 405,
      message: 'The HTTP method is not allowed for this resource.',
    },
    CONFLICT: {
      code: 'CONFLICT',
      statusCode: 409,
      message: 'The request conflicts with the current state of the resource.',
    },
    UNPROCESSABLE_ENTITY: {
      code: 'UNPROCESSABLE_ENTITY',
      statusCode: 422,
      message: 'The request is well-formed but contains semantic errors.',
    },
    TOO_MANY_REQUESTS: {
      code: 'TOO_MANY_REQUESTS',
      statusCode: 429,
      message: 'Rate limit exceeded. Please try again later.',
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
    SERVICE_UNAVAILABLE: {
      code: 'SERVICE_UNAVAILABLE',
      statusCode: 503,
      message: 'The service is temporarily unavailable.',
    },
    GATEWAY_TIMEOUT: {
      code: 'GATEWAY_TIMEOUT',
      statusCode: 504,
      message: 'The gateway timed out waiting for a response.',
    },
  },

  /**
   * AUTHENTICATION ERRORS
   * Errors related to user authentication and authorization
   */
  AUTH: {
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
    INVALID_CREDENTIALS: {
      code: 'INVALID_CREDENTIALS',
      statusCode: 401,
      message: 'Invalid credentials provided.',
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
    MISSING_ACCESS_TOKEN: {
      code: 'MISSING_ACCESS_TOKEN',
      statusCode: 401,
      message: 'Access token cookie is missing.',
    },
    MISSING_REFRESH_TOKEN: {
      code: 'MISSING_REFRESH_TOKEN',
      statusCode: 401,
      message: 'Refresh token cookie is missing.',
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
    REFRESH_TOKEN_REUSED: {
      code: 'REFRESH_TOKEN_REUSED',
      statusCode: 401,
      message: 'Refresh token reuse detected. Session revoked.',
    },
    SESSION_NOT_FOUND: {
      code: 'SESSION_NOT_FOUND',
      statusCode: 401,
      message: 'Session not found.',
    },
    SESSION_REVOKED: {
      code: 'SESSION_REVOKED',
      statusCode: 401,
      message: 'Session has been revoked.',
    },
    ACCESS_TOKEN_MISSING_BUT_REFRESH_PRESENT: {
      code: 'ACCESS_TOKEN_MISSING_BUT_REFRESH_PRESENT',
      statusCode: 401,
      message:
        'Access token is missing. A refresh token is present, please refresh your session.',
    },

    UNKNOWN_KEY_ID: {
      code: 'UNKNOWN_KEY_ID',
      statusCode: 401,
      message: 'Unknown token key id.',
    },
    MISSING_AUTH_HEADER: {
      code: 'MISSING_AUTH_HEADER',
      statusCode: 401,
      message: 'Authorization header is required.',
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

    ACCOUNT_LOCKED: {
      code: 'ACCOUNT_LOCKED',
      statusCode: 423,
      message: 'The account is temporarily locked.',
    },
    SESSION_EXPIRED: {
      code: 'SESSION_EXPIRED',
      statusCode: 401,
      message: 'The session has expired.',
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
  },

  /**
   * USER MANAGEMENT ERRORS
   * Errors related to user account operations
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
    USER_INACTIVE: {
      code: 'USER_INACTIVE',
      statusCode: 403,
      message: 'The user account is inactive.',
    },
    USER_SUSPENDED: {
      code: 'USER_SUSPENDED',
      statusCode: 403,
      message: 'The user account has been suspended.',
    },
    PROFILE_UPDATE_FAILED: {
      code: 'PROFILE_UPDATE_FAILED',
      statusCode: 422,
      message: 'Failed to update user profile.',
    },
  },

  /**
   * VALIDATION ERRORS
   * Errors related to data validation and format checking
   */
  VALIDATION: {
    MISSING_CSRF_HEADER: {
      code: 'MISSING_CSRF_HEADER',
      statusCode: 400,
      message: 'CSRF header is required.',
    },
    INVALID_CSRF_TOKEN: {
      code: 'INVALID_CSRF_TOKEN',
      statusCode: 403,
      message: 'CSRF token is invalid.',
    },
    ORIGIN_MISMATCH: {
      code: 'ORIGIN_MISMATCH',
      statusCode: 400,
      message: 'Origin or Referer validation failed.',
    },
    VALIDATION_ERROR: {
      code: 'VALIDATION_ERROR',
      statusCode: 400,
      message: 'Validation failed for the provided data.',
    },
    REQUIRED_FIELD_MISSING: {
      code: 'REQUIRED_FIELD_MISSING',
      statusCode: 400,
      message: 'One or more required fields are missing.',
    },
    INVALID_FORMAT: {
      code: 'INVALID_FORMAT',
      statusCode: 400,
      message: 'The data format is invalid.',
    },
    INVALID_EMAIL_FORMAT: {
      code: 'INVALID_EMAIL_FORMAT',
      statusCode: 400,
      message: 'Invalid email address format.',
    },
    INVALID_PASSWORD_FORMAT: {
      code: 'INVALID_PASSWORD_FORMAT',
      statusCode: 400,
      message: 'Password does not meet security requirements.',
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
   * Errors related to billing and subscription management
   */
  BILLING: {
    PAYMENT_REQUIRED: {
      code: 'PAYMENT_REQUIRED',
      statusCode: 402,
      message: 'Payment is required to access this resource.',
    },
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
    PAYMENT_FAILED: {
      code: 'PAYMENT_FAILED',
      statusCode: 402,
      message: 'Payment processing failed.',
    },
    STRIPE_CUSTOMER_NOT_FOUND: {
      code: 'STRIPE_CUSTOMER_NOT_FOUND',
      statusCode: 404,
      message: 'Customer not found in payment system.',
    },
    INVOICE_NOT_FOUND: {
      code: 'INVOICE_NOT_FOUND',
      statusCode: 404,
      message: 'Invoice not found.',
    },
    UNHANDLED_WEBHOOK_EVENT: {
      code: 'UNHANDLED_WEBHOOK_EVENT',
      statusCode: 500,
      message: 'Unhandled webhook event type.',
    },
  },

  /**
   * RESOURCE MANAGEMENT ERRORS
   * Errors related to resource operations and limits
   */
  RESOURCE: {
    RESOURCE_QUOTA_EXCEEDED: {
      code: 'RESOURCE_QUOTA_EXCEEDED',
      statusCode: 429,
      message: 'Resource quota has been exceeded.',
    },
    RESOURCE_LOCKED: {
      code: 'RESOURCE_LOCKED',
      statusCode: 423,
      message: 'The resource is currently locked.',
    },
    RESOURCE_CONFLICT: {
      code: 'RESOURCE_CONFLICT',
      statusCode: 409,
      message: 'Resource conflict detected.',
    },
    INSUFFICIENT_STORAGE: {
      code: 'INSUFFICIENT_STORAGE',
      statusCode: 507,
      message: 'Insufficient storage space available.',
    },
  },

  /**
   * ADMINISTRATIVE ERRORS
   * Errors related to administrative operations
   */
  ADMIN: {
    ADMIN_PRIVILEGES_REQUIRED: {
      code: 'ADMIN_PRIVILEGES_REQUIRED',
      statusCode: 403,
      message: 'Administrative privileges are required.',
    },
    CANNOT_DELETE_LAST_ADMIN: {
      code: 'CANNOT_DELETE_LAST_ADMIN',
      statusCode: 403,
      message: 'Cannot delete the last administrator account.',
    },
    OPERATION_NOT_PERMITTED: {
      code: 'OPERATION_NOT_PERMITTED',
      statusCode: 403,
      message: 'This operation is not permitted.',
    },
  },

  /**
   * SYSTEM ERRORS
   * Critical system-level errors
   */
  SYSTEM: {
    DATABASE_CONNECTION_ERROR: {
      code: 'DATABASE_CONNECTION_ERROR',
      statusCode: 503,
      message: 'Database connection failed.',
    },
    EXTERNAL_SERVICE_ERROR: {
      code: 'EXTERNAL_SERVICE_ERROR',
      statusCode: 502,
      message: 'External service is unavailable.',
    },
    CONFIGURATION_ERROR: {
      code: 'CONFIGURATION_ERROR',
      statusCode: null,
      message: 'System configuration error detected.',
    },
    MAINTENANCE_MODE: {
      code: 'MAINTENANCE_MODE',
      statusCode: 503,
      message: 'The system is currently under maintenance.',
    },
  },

  /**
   * PROCESS-LEVEL ERRORS
   * Critical errors that may cause process termination
   */
  PROCESS: {
    INVALID_ENV_VARIABLES: {
      code: 'INVALID_ENV_VARIABLES',
      statusCode: null,
      message: 'Invalid or missing environment variables.',
    },
    UNHANDLED_REJECTION: {
      code: 'UNHANDLED_REJECTION',
      statusCode: null,
      message: 'Unhandled promise rejection.',
    },
    UNCAUGHT_EXCEPTION: {
      code: 'UNCAUGHT_EXCEPTION',
      statusCode: null,
      message: 'Uncaught exception occurred.',
    },
    MEMORY_LIMIT_EXCEEDED: {
      code: 'MEMORY_LIMIT_EXCEEDED',
      statusCode: null,
      message: 'Memory limit exceeded.',
    },
  },

  /**
   * CRYPTOGRAPHIC ERRORS
   * Errors related to encryption, hashing, and security operations
   */
  CRYPTO: {
    ENCRYPTION_FAILED: {
      code: 'ENCRYPTION_FAILED',
      statusCode: 500,
      message: 'Encryption operation failed.',
    },
    DECRYPTION_FAILED: {
      code: 'DECRYPTION_FAILED',
      statusCode: 500,
      message: 'Decryption operation failed.',
    },
    HASHING_ERROR: {
      code: 'HASHING_ERROR',
      statusCode: 500,
      message: 'Hash generation failed.',
    },
    SIGNATURE_VERIFICATION_FAILED: {
      code: 'SIGNATURE_VERIFICATION_FAILED',
      statusCode: 401,
      message: 'Signature verification failed.',
    },
  },
};

export default ErrorCodes;

const successCodes = {
  // =================================
  // Account Module (Password, etc.)
  // =================================
  ACCOUNT: {
    PASSWORD_RESET_REQUESTED: {
      code: 'PASSWORD_RESET_LINK_SENT',
      message:
        'If an account with that email exists, a password reset link has been sent.',
      statusCode: 200,
    },
    PASSWORD_RESET_COMPLETED: {
      code: 'PASSWORD_RESET_SUCCESSFUL',
      message:
        'Your password has been reset successfully. Please log in again.',
      statusCode: 200,
    },
  },

  // =================================
  // Admin Module
  // =================================
  ADMIN: {
    USERS_LISTED: {
      code: 'USERS_FETCHED_SUCCESSFULLY',
      message: 'User list retrieved successfully.',
      statusCode: 200,
      sendFields: {
        data: 'Array of user objects.',
        pagination: {
          total: 'Total number of users.',
          page: 'Current page number.',
          limit: 'Items per page.',
        },
      },
    },
    USER_FETCHED: {
      code: 'USER_DETAILS_RETRIEVED',
      message: 'User details retrieved successfully.',
      statusCode: 200,
      sendFields: {
        user: 'The user object.',
      },
    },
    USER_UPDATED: {
      code: 'USER_UPDATED_SUCCESSFULLY',
      message: 'User account updated successfully.',
      statusCode: 200,
      sendFields: {
        user: 'The updated user object.',
      },
    },
    USER_UNLOCKED: {
      code: 'USER_UNLOCKED_SUCCESSFULLY',
      message: 'User account has been unlocked and login attempts reset.',
      statusCode: 200,
    },
    USER_VERIFIED: {
      code: 'USER_VERIFIED_SUCCESSFULLY',
      message: 'User email has been manually marked as verified.',
      statusCode: 200,
    },
    USER_DELETED: {
      code: 'USER_DELETED_SUCCESSFULLY',
      message: 'User and all associated data have been permanently deleted.',
      statusCode: 200,
    },
  },

  // =================================
  // Auth Module
  // =================================
  AUTH: {
    REGISTER: {
      code: 'USER_REGISTERED_SUCCESSFULLY',
      message:
        'User registered successfully. Please check your email to verify your account.',
      statusCode: 201,
      sendFields: {
        data: {
          email: "The user's email.",
          name: "The user's name.",
          role: "The user's role.",
          isEmailVerified:
            'Boolean indicating email verification status (false).',
        },
      },
    },
    EMAIL_VERIFIED: {
      code: 'EMAIL_VERIFIED_SUCCESSFULLY',
      message: 'Email verified successfully. You can now log in.',
      statusCode: 200,
    },

    LOGIN_SUCCESS: {
      code: 'LOGIN_SUCCESSFUL',
      message: 'User logged in successfully.',
      statusCode: 200,
      sendFields: {
        data: {
          accessToken: 'The JWT access token.',
        },
      },
    },
    LOGIN_TFA_REQUIRED: {
      code: 'LOGIN_TFA_REQUIRED',
      message:
        'Password verified. Please complete the second factor authentication.',
      statusCode: 200,
      sendFields: {
        data: {
          accessToken: 'The short-lived TFA challenge token.',
          challengeToken: 'The same TFA challenge token.',
        },
      },
    },
    FULL_VERIFICATION_REQUIRED: {
      code: 'FULL_VERIFICATION_REQUIRED',
      message: `
    Your account has been locked due to multiple failed login attempts or suspicious activity.
    To regain access, please click the confirmation link we sent to your email,
    or if you have 2FA enabled, use your TOTP code.
  `,
      statusCode: 423,
      sendFields: {
        data: {
          adaptiveOtpRequired:
            'Boolean indicating whether the user must verify their email using the OTP code sent.',
          userIdentifier: 'The email address of the user.',
        },
      },
    },

    LOGOUT_SUCCESS: {
      code: 'LOGOUT_SUCCESSFUL',
      message: 'You have been logged out successfully.',
      statusCode: 200,
    },
    TFA_VERIFIED: {
      code: 'TFA_VERIFICATION_SUCCESSFUL',
      message: 'Two-factor authentication successful. Login complete.',
      statusCode: 200,
      sendFields: {
        accessToken: 'The JWT access token.',
      },
    },
    PASSWORD_RESET_REQUIRED: {
      code: 'PASSWORD_RESET_REQUIRED',
      message:
        'Password reset is required to continue. Please reset your password to proceed.',
      statusCode: 200,
      sendFields: {
        passwordResetRequired:
          'Boolean indicating password reset is required (true).',
        passwordResetAccessToken:
          'Temporary JWT token for password reset verification.',
        userIdentifier: 'User email address for password reset.',
      },
    },
    EMAIL_VERIFICATION_RESENT: {
      code: 'VERIFICATION_EMAIL_RESENT',
      message: 'A new verification email has been sent to your address.',
      statusCode: 200,
    },
    SESSION_REFRESHED: {
      code: 'SESSION_REFRESHED_SUCCESSFULLY',
      message:
        'Session refreshed successfully. A new access token has been issued.',
      statusCode: 200,
      sendFields: {
        accessToken: 'The new JWT access token.',
      },
    },
    CSRF_TOKEN_GENERATED: {
      code: 'CSRF_TOKEN_FETCHED',
      message: 'CSRF token retrieved successfully.',
      statusCode: 200,
      sendFields: {
        csrfToken: 'The CSRF protection token.',
      },
    },
    SESSIONS_LISTED: {
      code: 'USER_SESSIONS_FETCHED',
      message: 'Active user sessions retrieved successfully.',
      statusCode: 200,
      sendFields: {
        sessions: 'An array of active user session objects.',
      },
    },
    SESSION_REVOKED: {
      code: 'SESSION_REVOKED_SUCCESSFULLY',
      message: 'The user session was revoked successfully.',
      statusCode: 200,
    },

    OTHER_SESSIONS_REVOKED: {
      code: 'ALL_OTHER_SESSIONS_REVOKED',
      message: 'All other active user sessions were revoked successfully.',
      statusCode: 200,
    },
    ACCOUNT_LOCK_STATUS_CHECK: {
      code: 'ACCOUNT_LOCK_STATUS_CHECK',
      statusCode: 200,
      message:
        'If your account had been locked, a verification link would have been sent to your registered email.',
    },
    MAGIC_LINK_SENT: {
      code: 'MAGIC_LINK_SENT',
      message: 'If an account exists, a magic login link has been sent.',
      statusCode: 200,
    },
  },

  // =================================
  // Billing Module
  // =================================
  BILLING: {
    WEBHOOK_RECEIVED: {
      code: 'WEBHOOK_PROCESSED_SUCCESSFULLY',
      message: 'Webhook received and acknowledged.',
      statusCode: 200,
    },
    CHECKOUT_SESSION_CREATED: {
      code: 'CHECKOUT_URL_GENERATED',
      message: 'Checkout session created successfully.',
      statusCode: 200,
      sendFields: {
        url: 'The Stripe checkout session URL.',
      },
    },
    PRO_FEATURE_ACCESSED: {
      code: 'PRO_FEATURE_ACCESS_GRANTED',
      message: 'Welcome! You have access to this exclusive Pro feature.',
      statusCode: 200,
    },
  },

  // =================================
  // Health Module
  // =================================
  HEALTH: {
    CHECK_SUCCESS: {
      code: 'HEALTH_CHECK_OK',
      message: 'System health check successful.',
      statusCode: 200,
      sendFields: {
        status: 'String status ("ok").',
        timestamp: 'ISO string of the check time.',
        checks: 'Array of dependency check results (database, redis).',
      },
    },
    CHECK_FAILURE: {
      code: 'HEALTH_CHECK_NOT_OK',
      message: 'System health check Not successful.',
      statusCode: 503,
      sendFields: {
        status: 'String status ("error").',
        timestamp: 'ISO string of the check time.',
        checks: 'Array of dependency check results (database, redis).',
      },
    },
  },

  // =================================
  // Two-Factor Auth (TFA) Module
  // =================================
  TFA: {
    SETUP_INITIATED: {
      code: 'TFA_SETUP_INITIATED',
      message:
        'TFA setup initiated. Scan the QR code and enter the token to verify.',
      statusCode: 200,
      sendFields: {
        qrCodeURL: 'Data URL for the QR code image.',
        manualEntryCode: 'The secret key for manual entry.',
      },
    },
    SETUP_COMPLETED: {
      code: 'TFA_ENABLED_SUCCESSFULLY',
      message:
        'Two-factor authentication has been enabled. Store your recovery codes in a safe place.',
      statusCode: 200,
      sendFields: {
        recoveryCodes: 'An array of single-use recovery codes.',
      },
    },
    DISABLED: {
      code: 'TFA_DISABLED_SUCCESSFULLY',
      message: 'Two-factor authentication has been disabled.',
      statusCode: 200,
    },
  },

  // =================================
  // Users Module
  // =================================
  USERS: {
    PROFILE_FETCHED: {
      code: 'USER_PROFILE_RETRIEVED',
      message: 'User profile data retrieved successfully.',
      statusCode: 200,
      sendFields: {
        user: 'The user profile object.',
      },
    },
    PROFILE_UPDATED: {
      code: 'USER_PROFILE_UPDATED',
      message: 'User profile updated successfully.',
      statusCode: 200,
      sendFields: {
        user: 'The updated user profile object.',
      },
    },
    AVATAR_UPLOAD_URL_GENERATED: {
      code: 'AVATAR_UPLOAD_URL_GENERATED',
      message: 'Avatar upload URL generated successfully.',
      statusCode: 200,
      sendFields: {
        url: 'The presigned URL for the upload.',
        fields: 'Any required fields for the form post.',
      },
    },
    AVATAR_UPLOAD_CONFIRMED: {
      code: 'AVATAR_UPLOAD_CONFIRMED',
      message: 'Avatar updated successfully.',
      statusCode: 200,
      sendFields: {
        user: 'The updated user profile object with the new avatar URL.',
      },
    },
    PASSWORD_UPDATED: {
      code: 'PASSWORD_UPDATED_SUCCESSFULLY',
      message: 'Password updated successfully.',
      statusCode: 200,
    },
    EMAIL_CHANGE_REQUESTED: {
      code: 'EMAIL_CHANGE_VERIFICATION_SENT',
      message:
        'A verification link has been sent to your new email address to confirm the change.',
      statusCode: 200,
    },
  },
};

export default successCodes;

type SuccessModule = keyof typeof successCodes;

type SuccessCode<T extends SuccessModule> = keyof (typeof successCodes)[T];

export type SuccessPath = {
  [M in SuccessModule]: `S-${M}.${SuccessCode<M> & string}`;
}[SuccessModule];

export interface ApiResponse {
  code: string;
  message: string;
  statusCode: number;
}

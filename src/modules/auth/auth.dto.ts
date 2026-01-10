import { z } from 'zod';

import { registry } from '@/lib/openapi-registry';
import { passwordRegex } from '@/modules/account/account.dto';
import { exampleRegisterUserPayload } from '@/shared/examples/user.examples';
import { firstOrPrimitive } from '@/shared/utils/dto.util';

/**
 * @openapi
 * components:
 *   schemas:
 *     RegisterUserInput:
 *       type: object
 *       required:
 *         - email
 *         - password
 *       properties:
 *         name:
 *           type: string
 *           minLength: 2
 *           description: Optional display name for the new account.
 *         email:
 *           type: string
 *           format: email
 *           description: Unique email address used for authentication.
 *         password:
 *           type: string
 *           minLength: 12
 *           description: >
 *             Strong password that uses at least three of the four categories:
 *             lowercase, uppercase, numbers, and special characters.
 *     VerifyEmailQuery:
 *       type: object
 *       required:
 *         - token
 *       properties:
 *         token:
 *           type: string
 *           description: Email verification token from the confirmation email.
 *     VerifyEmailBody:
 *       type: object
 *       required:
 *         - email
 *         - totp
 *       properties:
 *         email:
 *           type: string
 *           format: email
 *           description: User's email address
 *         totp:
 *           type: string
 *           description: Time-based one-time password from authenticator
 *     LoginInput:
 *       type: object
 *       required:
 *         - email
 *         - password
 *       properties:
 *         email:
 *           type: string
 *           format: email
 *           description: Email address registered to the account.
 *         password:
 *           type: string
 *           minLength: 1
 *           description: Account password.
 *     VerifyTwoFactorInput:
 *       type: object
 *       required:
 *         - challengeToken
 *         - tfaCode
 *       properties:
 *         challengeToken:
 *           type: string
 *           description: Short-lived token issued after password verification.
 *         tfaCode:
 *           type: string
 *           pattern: '^\d{6}$'
 *           description: Six digit TOTP code from the authenticator app.
 *     ResendVerificationInput:
 *       type: object
 *       required:
 *         - email
 *       properties:
 *         email:
 *           type: string
 *           format: email
 *           description: Email address requesting another verification link.
 *         type:
 *           type: string
 *           enum: [emailVerification, AdaptiveEmailVerification]
 *           description: Type of verification email to resend.
 *     VerifyRecoveryCodeInput:
 *       type: object
 *       required:
 *         - email
 *         - recoveryCode
 *       properties:
 *         email:
 *           type: string
 *           format: email
 *           description: User's email address.
 *         recoveryCode:
 *           type: string
 *           description: One of the backup recovery codes generated during TFA setup.
 *     MagicLoginRequestInput:
 *       type: object
 *       required:
 *         - email
 *       properties:
 *         email:
 *           type: string
 *           format: email
 *           description: Email address to send the magic login link to.
 *     VerifyMagicLinkInput:
 *       type: object
 *       required:
 *         - token
 *       properties:
 *         token:
 *           type: string
 *           description: The magic link token extracted from the URL.
 *     ErrorResponse:
 *       type: object
 *       required:
 *         - message
 *         - code
 *       properties:
 *         message:
 *           type: string
 *           description: Human readable explanation of the error.
 *         code:
 *           type: string
 *           description: Stable error code that maps to internal error catalog.
 */

const registerUserSchema = z.object({
  body: z.object({
    name: z.preprocess(
      (v) => firstOrPrimitive(v, 'string'),
      z
        .string()
        .min(2, { message: 'Name must be at least 2 characters' })
        .optional()
    ),
    email: z.preprocess(
      (v) => firstOrPrimitive(v, 'string'),
      z.email({ message: 'Invalid email address' })
    ),
    password: z.preprocess(
      (v) => firstOrPrimitive(v, 'string'),
      z
        .string()
        .min(12, { message: 'Password must be at least 12 characters' })
        .regex(passwordRegex, {
          message:
            'Password must include characters from at least three of these categories: lowercase letters, uppercase letters, numbers, special characters',
        })
    ),
  }),
});

registry.register(
  'RegisterUserInput',
  registerUserSchema.shape.body.openapi({
    description: 'Payload for creating a new user account.',
    example: exampleRegisterUserPayload,
  })
);

const verifyEmailGetSchema = z.object({
  query: z.object({
    token: z.preprocess((v) => firstOrPrimitive(v, 'string'), z.string()),
  }),
});

const verifyEmailPostSchema = z.object({
  body: z.object({
    email: z.preprocess(
      (v) => firstOrPrimitive(v, 'string'),
      z.email({ message: 'Invalid email address' })
    ),
    totp: z.string(),
  }),
});

registry.register(
  'VerifyEmailQuery',
  verifyEmailGetSchema.shape.query.openapi({
    description: 'Token query parameter used to confirm email ownership.',
  })
);

registry.register(
  'VerifyEmailBody',
  verifyEmailPostSchema.shape.body.openapi({
    description: 'Email and TOTP for locked account verification.',
  })
);

const loginSchema = z.object({
  body: z.object({
    email: z.preprocess(
      (v) => firstOrPrimitive(v, 'string'),
      z.email({ message: 'Invalid email address' })
    ),
    password: z.preprocess(
      (v) => firstOrPrimitive(v, 'string'),
      z.string().min(1, { message: 'Password is required' })
    ),
  }),
});
registry.register(
  'LoginInput',
  loginSchema.shape.body.openapi({
    description:
      'Credentials used to authenticate an existing user. Includes optional adaptive verification for locked accounts.',
  })
);

const verify2fa = z.object({
  body: z.object({
    challengeToken: z.preprocess(
      (v) => firstOrPrimitive(v, 'string'),
      z.string()
    ),
    tfaCode: z.preprocess(
      (v) => firstOrPrimitive(v, 'string'),
      z
        .string()
        .length(6, { message: '2FA code must be exactly 6 digits' })
        .regex(/^\d{6}$/, { message: '2FA code must be numeric' })
    ),
  }),
});
registry.register(
  'VerifyTwoFactorInput',
  verify2fa.shape.body.openapi({
    description:
      'Challenge token and TOTP code used to complete a two-factor login.',
  })
);

const resendEmailSchema = z.object({
  body: z.object({
    email: z.preprocess(
      (v) => firstOrPrimitive(v, 'string'),
      z.email({ message: 'Invalid email address' })
    ),
    type: z.enum(['emailVerification', 'AdaptiveEmailVerification']),
  }),
});

registry.register(
  'ResendVerificationInput',
  resendEmailSchema.shape.body.openapi({
    description: 'Email address requesting a new verification link.',
  })
);

const verifyRecoveryCodeSchema = z.object({
  body: z.object({
    email: z.preprocess(
      (v) => firstOrPrimitive(v, 'string'),
      z.email({ message: 'Invalid email address' })
    ),
    recoveryCode: z.preprocess(
      (v) => firstOrPrimitive(v, 'string'),
      z.string().min(1, { message: 'Recovery code is required' })
    ),
  }),
});

registry.register(
  'VerifyRecoveryCodeInput',
  verifyRecoveryCodeSchema.shape.body.openapi({
    description: 'Login payload using a single-use recovery code.',
  })
);

const magicLoginRequestSchema = z.object({
  body: z.object({
    email: z.preprocess(
      (v) => firstOrPrimitive(v, 'string'),
      z.email({ message: 'Invalid email address' })
    ),
  }),
});

registry.register(
  'MagicLoginRequestInput',
  magicLoginRequestSchema.shape.body.openapi({
    description: 'Email address to send the magic login link to.',
  })
);

const verifyMagicLinkSchema = z.object({
  body: z.object({
    token: z.preprocess(
      (v) => firstOrPrimitive(v, 'string'),
      z.string().min(1, { message: 'Token is required' })
    ),
  }),
});

registry.register(
  'VerifyMagicLinkInput',
  verifyMagicLinkSchema.shape.body.openapi({
    description: 'The magic link token extracted from the URL.',
  })
);

export type resendEmailInputType = z.infer<typeof resendEmailSchema>;
export type RegisterUserInputType = z.infer<typeof registerUserSchema>;
export type VerifyEmailGetType = z.infer<typeof verifyEmailGetSchema>;
export type VerifyEmailPostType = z.infer<typeof verifyEmailPostSchema>;
export type LoginInputType = z.infer<typeof loginSchema>;
export type verify2faType = z.infer<typeof verify2fa>;
export type VerifyRecoveryCodeInputType = z.infer<
  typeof verifyRecoveryCodeSchema
>;
export type MagicLoginRequestInputType = z.infer<
  typeof magicLoginRequestSchema
>;
export type VerifyMagicLinkInputType = z.infer<typeof verifyMagicLinkSchema>;

export {
  loginSchema,
  magicLoginRequestSchema,
  registerUserSchema,
  resendEmailSchema,
  verify2fa,
  verifyEmailGetSchema,
  verifyEmailPostSchema,
  verifyMagicLinkSchema,
  verifyRecoveryCodeSchema,
};

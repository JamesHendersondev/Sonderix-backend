import { registry } from '@/lib/openapi-registry';
import { z } from 'zod';
import { exampleRegisterUserPayload } from '@/shared/examples/user.examples';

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

/*
### Password Policy:
  - Minimum length 12
  - At least three of these four categories required
  - Lowercase letters a through z
  - Uppercase letters A through Z
  - Numbers 0 through 9
  - Special symbols e g !@#$%^&*()
*/

const passwordRegex =
  /^(?=.{12,}$)(?:(?=.*\p{Ll})(?=.*\p{Lu})(?=.*\p{N})|(?=.*\p{Ll})(?=.*\p{Lu})(?=.*[\p{P}\p{S}])|(?=.*\p{Ll})(?=.*\p{N})(?=.*[\p{P}\p{S}])|(?=.*\p{Lu})(?=.*\p{N})(?=.*[\p{P}\p{S}])).+$/u;

const registerUserSchema = z.object({
  body: z.object({
    name: z.preprocess(
      (val) => {
        if (Array.isArray(val)) return val[0];
        if (val == null) return undefined;
        return String(val);
      },
      z
        .string()
        .min(2, { message: 'Name must be at least 2 characters' })
        .optional()
    ),
    email: z.preprocess(
      (val) => {
        if (Array.isArray(val)) return val[0];
        if (val == null) return '';
        return String(val);
      },
      z.string().email({ message: 'Invalid email address' })
    ),
    password: z.preprocess(
      (val) => {
        if (Array.isArray(val)) return val[0];
        if (val == null) return '';
        return String(val);
      },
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

const verifyEmailSchema = z.object({
  query: z.object({
    token: z.preprocess(
      (val) => {
        if (Array.isArray(val)) return val[0];
        if (val == null) return '';
        return String(val);
      },
      z.string().min(1, { message: 'Token is required' })
    ),
  }),
});
registry.register(
  'VerifyEmailQuery',
  verifyEmailSchema.shape.query.openapi({
    description: 'Token query parameter used to confirm email ownership.',
  })
);

const loginSchema = z.object({
  body: z.object({
    email: z.preprocess(
      (val) => {
        if (Array.isArray(val)) return val[0];
        if (val == null) return '';
        return String(val);
      },
      z.string().email({ message: 'Invalid email address' })
    ),
    password: z.preprocess(
      (val) => {
        if (Array.isArray(val)) return val[0];
        if (val == null) return '';
        return String(val);
      },
      z.string().min(1, { message: 'Password is required' })
    ),
  }),
});
registry.register(
  'LoginInput',
  loginSchema.shape.body.openapi({
    description: 'Credentials used to authenticate an existing user.',
  })
);

const verify2fa = z.object({
  body: z.object({
    challengeToken: z.preprocess((val) => {
      if (Array.isArray(val)) return val[0];
      if (val == null) return '';
      return String(val);
    }, z.string()),
    tfaCode: z.preprocess(
      (val) => {
        if (Array.isArray(val)) return val[0];
        if (val == null) return '';
        return String(val);
      },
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
      (val) => {
        if (Array.isArray(val)) return val[0];
        if (val == null) return '';
        return String(val);
      },
      z.string().email({ message: 'Invalid email address' })
    ),
  }),
});
registry.register(
  'ResendVerificationInput',
  resendEmailSchema.shape.body.openapi({
    description: 'Email address requesting a new verification link.',
  })
);

export type resendEmailInputType = z.infer<typeof resendEmailSchema>;
export type RegisterUserInputType = z.infer<typeof registerUserSchema>;
export type VerifyEmailInputType = z.infer<typeof verifyEmailSchema>;
export type LoginInputType = z.infer<typeof loginSchema>;
export type verify2faType = z.infer<typeof verify2fa>;

export {
  registerUserSchema,
  verifyEmailSchema,
  loginSchema,
  resendEmailSchema,
  verify2fa,
};

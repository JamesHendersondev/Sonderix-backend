import { z } from 'zod';

import { registry } from '@/lib/openapi-registry';
import { firstOrPrimitive } from '@/shared/utils/dto.util';

/**
 * @openapi
 * components:
 *   schemas:
 *     ForgotPasswordInput:
 *       type: object
 *       required:
 *         - email
 *       properties:
 *         email:
 *           type: string
 *           format: email
 *           description: Email address to send the password reset link to.
 *     ResetPasswordInput:
 *       type: object
 *       required:
 *         - password
 *       properties:
 *         token:
 *           type: string
 *           nullable: true
 *           description: >
 *             Email verification token (for forgot password flow).
 *             Set to null or omit when using passwordReset JWT token in Authorization header.
 *         password:
 *           type: string
 *           minLength: 12
 *           description: >
 *             Strong password that uses at least three of the four categories:
 *             lowercase, uppercase, numbers, and special characters.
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

export const passwordRegex =
  /^(?=.{12,}$)(?:(?=.*\p{Ll})(?=.*\p{Lu})(?=.*\p{N})|(?=.*\p{Ll})(?=.*\p{Lu})(?=.*[\p{P}\p{S}])|(?=.*\p{Ll})(?=.*\p{N})(?=.*[\p{P}\p{S}])|(?=.*\p{Lu})(?=.*\p{N})(?=.*[\p{P}\p{S}])).+$/u;

const forgotPasswordSchema = z.object({
  body: z.object({
    email: z.preprocess(
      (v) => firstOrPrimitive(v, 'string'),
      z.email({ message: 'Invalid email address' })
    ),
  }),
});
registry.register(
  'ForgotPasswordInput',
  forgotPasswordSchema.shape.body.openapi({
    description: 'Email payload to request a password reset link.',
  })
);

const PasswordResetSchema = z
  .object({
    body: z.object({
      token: z.preprocess(
        (v) => firstOrPrimitive(v, 'string'),
        z.string().min(1).optional()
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
    headers: z
      .object({
        authorization: z.string().optional(),
      })
      .catchall(z.unknown()),
  })
  .refine(
    (data) => {
      const hasAuthHeader = data.headers?.authorization?.startsWith('Bearer ');
      const hasToken = !!data.body.token;
      return hasAuthHeader || hasToken;
    },
    {
      message: 'Either Authorization header or token in body must be provided',
      path: ['body', 'token'],
    }
  );

registry.register(
  'ResetPasswordInput',
  PasswordResetSchema.shape.body.openapi({
    description:
      'Token and password values required to complete a password reset. Token can be null when using JWT in Authorization header.',
  })
);

export type forgotPasswordInputType = z.infer<typeof forgotPasswordSchema>;
export type PasswordResetInputType = z.infer<typeof PasswordResetSchema>;
export { forgotPasswordSchema, PasswordResetSchema };

import { z } from 'zod';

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

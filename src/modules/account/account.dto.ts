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

const forgotPasswordSchema = z.object({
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

const PasswordResetSchema = z.object({
  body: z.object({
    token: z.preprocess((val) => {
      if (Array.isArray(val)) return val[0];
      if (val == null) return '';
      return String(val);
    }, z.string().min(1)),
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
export type forgotPasswordInputType = z.infer<typeof forgotPasswordSchema>;
export type PasswordResetInputType = z.infer<typeof PasswordResetSchema>;
export { forgotPasswordSchema, PasswordResetSchema };

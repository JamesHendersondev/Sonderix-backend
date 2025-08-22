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
    name: z.string().min(2, 'Name must be at least 2 characters').optional(),
    email: z.string().email('Invalid email address'),
    password: z
      .string()
      .min(12, 'Password must be at least 12 characters')
      .regex(
        passwordRegex,
        'Password must include characters from at least three of these categories: lowercase letters, uppercase letters, numbers, special characters'
      ),
  }),
});

const verifyEmailSchema = z.object({
  query: z.object({
    token: z.string().min(1, 'Token is required'),
  }),
});

export { registerUserSchema, verifyEmailSchema };

import { z } from 'zod';

const enableTfaSchema = z.object({
  body: z.object({
    token: z.preprocess(
      (val) => {
        if (Array.isArray(val)) return val[0];
        if (val == null) return '';
        return String(val);
      },
      z
        .string()
        .min(1, { message: 'Token is required' })
        .regex(/^\d{6}$/, { message: 'Token must be exactly 6 digits' })
    ),
  }),
});

export type enableTfaSchemaType = z.infer<typeof enableTfaSchema>;

export { enableTfaSchema };

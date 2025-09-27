import { Plan } from '@prisma/client';
import { z } from 'zod';

const createCheckoutSessionSchema = z.object({
  body: z.object({
    plan: z.preprocess((val) => {
      if (Array.isArray(val)) return val[0];
      if (val == null) return '';
      return String(val);
    }, z.nativeEnum(Plan)),
  }),
});

export type createCheckoutSessionSchemaType = z.infer<
  typeof createCheckoutSessionSchema
>;

export { createCheckoutSessionSchema };

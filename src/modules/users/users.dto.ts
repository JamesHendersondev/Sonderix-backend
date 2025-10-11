import { z } from 'zod';

const updateUserSchema = z.object({
  body: z
    .object({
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
    })
    .refine(
      (data) => {
        return Object.values(data).some((value) => value !== undefined);
      },
      {
        message: 'At least one field must be provided for update',
        params: { availableFields: ['name'] },
      }
    ),
});

export type updateUserSchemaType = z.infer<typeof updateUserSchema>;
export { updateUserSchema };

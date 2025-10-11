import { z } from 'zod';

const AVAILABLE_FIELDS = ['name'];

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
        message: `At least one field must be provided for update. Available fields: ${AVAILABLE_FIELDS.join(', ')}`,
      }
    ),
});

type BaseUpdateUserType = z.infer<typeof updateUserSchema>;

export type updateUserSchemaType = {
  body: RequireAtLeastOne<BaseUpdateUserType['body']>;
};

type RequireAtLeastOne<T> = {
  [K in keyof T]-?: Required<Pick<T, K>> &
    Partial<Pick<T, Exclude<keyof T, K>>>;
}[keyof T];

export { updateUserSchema };

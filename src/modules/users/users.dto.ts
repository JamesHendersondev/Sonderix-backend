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

const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png'];

const generateAvatarUploadUrlSchema = z.object({
  body: z.object({
    contentType: z.preprocess((val) => {
      if (Array.isArray(val)) return val[0];
      if (val == null) return undefined;
      return String(val);
    }, z.enum(allowedTypes)),
    fileSize: z.preprocess(
      (val) => {
        if (Array.isArray(val)) return Number(val[0]);
        if (val == null) return undefined;
        return Number(val);
      },
      z.number().max(5 * 1024 * 1024)
    ),
  }),
});

const confirmAvatarUploadSchema = z.object({
  body: z.object({
    fileUrl: z.preprocess((val) => {
      if (Array.isArray(val)) return val[0];
      if (val == null) return undefined;
      return String(val);
    }, z.string().url()),
  }),
});

type BaseUpdateUserType = z.infer<typeof updateUserSchema>;

export type updateUserSchemaType = {
  body: RequireAtLeastOne<BaseUpdateUserType['body']>;
};

type RequireAtLeastOne<T> = {
  [K in keyof T]-?: Required<Pick<T, K>> &
    Partial<Pick<T, Exclude<keyof T, K>>>;
}[keyof T];

export type GenerateAvatarUploadUrlSchemaType = z.infer<
  typeof generateAvatarUploadUrlSchema
>;
export type ConfirmAvatarUploadSchemaType = z.infer<
  typeof confirmAvatarUploadSchema
>;

export {
  updateUserSchema,
  generateAvatarUploadUrlSchema,
  confirmAvatarUploadSchema,
};

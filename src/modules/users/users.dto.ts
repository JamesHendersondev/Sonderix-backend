import { z } from 'zod';

import { registry } from '@/lib/openapi-registry';
import { passwordRegex } from '@/modules/account/account.dto';

/**
 * @openapi
 * components:
 *   schemas:
 *     UpdateUserProfileInput:
 *       type: object
 *       description: Payload for updating the authenticated user's profile.
 *       properties:
 *         name:
 *           type: string
 *           minLength: 2
 *           description: Display name to associate with the account.
 *     GenerateAvatarUploadUrlInput:
 *       type: object
 *       required:
 *         - contentType
 *         - fileSize
 *       properties:
 *         contentType:
 *           type: string
 *           description: MIME type for the avatar image upload.
 *           enum:
 *             - image/jpeg
 *             - image/jpg
 *             - image/png
 *         fileSize:
 *           type: integer
 *           format: int64
 *           maximum: 5242880
 *           description: File size in bytes (max 5MB).
 *     ConfirmAvatarUploadInput:
 *       type: object
 *       required:
 *         - public_id
 *         - version
 *         - signature
 *         - bytes
 *         - secure_url
 *       properties:
 *         public_id:
 *           type: string
 *           description: Cloudinary public identifier.
 *         version:
 *           type: integer
 *           description: Version returned by Cloudinary.
 *         signature:
 *           type: string
 *           description: Upload signature returned by Cloudinary.
 *         bytes:
 *           type: integer
 *           description: File size in bytes.
 *         secure_url:
 *           type: string
 *           format: uri
 *           description: Hosted URL for the uploaded avatar.
 *         asset_id:
 *           type: string
 *           description: Optional Cloudinary asset identifier.
 *         resource_type:
 *           type: string
 *           description: Optional resource type supplied by Cloudinary.
 *         format:
 *           type: string
 *           description: Optional file format value.
 *         etag:
 *           type: string
 *           description: Optional etag for cache validation.
 *         folder:
 *           type: string
 *           description: Optional folder where the asset is stored.
 *         path:
 *           type: string
 *           description: Optional relative path of the asset.
 *         original_filename:
 *           type: string
 *           description: Optional original filename before upload.
 *     UpdatePasswordInput:
 *       type: object
 *       description: Payload For Updating User Password if user Logged in.
 *       properties:
 *         currentPassword:
 *           type: string
 *           minLength: 12
 *           description: User Account Current Password
 *         newPassword:
 *           type: string
 *           minLength: 12
 *           description: >
 *             Strong password that uses at least three of the four categories:
 *             lowercase, uppercase, numbers, and special characters.
 *     UpdateEmailSchema:
 *       type: object
 *       description: Payload For user Change email when Logged in.
 *       properties:
 *         currentPassword:
 *           type: string
 *           minLength: 12
 *           description: User Account Current Password
 *         newEmail:
 *           type: string
 *           description: Must be Working Non used Email address
 */

const AVAILABLE_FIELDS = ['name'];

const firstOrPrimitive = (
  val: unknown,
  type: 'string' | 'number' = 'string'
): unknown => {
  if (Array.isArray(val)) val = val[0];

  if (val == null || (type === 'string' && val === '')) return undefined;

  if (type === 'string') {
    if (
      typeof val === 'string' ||
      typeof val === 'number' ||
      typeof val === 'boolean' ||
      typeof val === 'bigint' ||
      typeof val === 'symbol'
    ) {
      return String(val);
    }
    return undefined;
  }

  return val;
};

const updateUserSchema = z.object({
  body: z
    .object({
      name: z.preprocess(
        (v) => firstOrPrimitive(v, 'string'),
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
registry.register(
  'UpdateUserProfileInput',
  updateUserSchema.shape.body.openapi({
    description:
      'Fields allowed when updating the signed-in user profile. Provide at least one attribute.',
  })
);

const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png'];

const preprocessNumber = (val: unknown) => {
  if (Array.isArray(val)) val = val[0];
  if (val == null || val === '') return undefined;
  const parsed = Number(val);
  if (Number.isNaN(parsed)) return undefined;
  return parsed;
};

const generateAvatarUploadUrlSchema = z.object({
  body: z.object({
    contentType: z.preprocess(
      (v) => firstOrPrimitive(v, 'string'),
      z.enum(allowedTypes)
    ),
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
registry.register(
  'GenerateAvatarUploadUrlInput',
  generateAvatarUploadUrlSchema.shape.body.openapi({
    description:
      'Content type and file size used to issue a signed upload URL for avatar uploads.',
  })
);

const confirmAvatarUploadSchema = z.object({
  body: z
    .object({
      public_id: z.preprocess(
        (v) => firstOrPrimitive(v, 'string'),
        z.string().min(1, { message: 'public_id is required' })
      ),
      version: z.preprocess(
        preprocessNumber,
        z
          .number()
          .int()
          .positive({ message: 'version must be a positive integer' })
      ),
      signature: z.preprocess(
        (v) => firstOrPrimitive(v, 'string'),
        z.string().min(1, { message: 'signature is required' })
      ),
      bytes: z.preprocess(
        preprocessNumber,
        z.number().positive({ message: 'bytes must be a positive number' })
      ),
      secure_url: z.preprocess((v) => firstOrPrimitive(v, 'string'), z.url()),
      asset_id: z.preprocess(
        (v) => firstOrPrimitive(v, 'string'),
        z.string().optional()
      ),
      resource_type: z.preprocess(
        (v) => firstOrPrimitive(v, 'string'),
        z.string().optional()
      ),
      format: z.preprocess(
        (v) => firstOrPrimitive(v, 'string'),
        z.string().optional()
      ),
      etag: z.preprocess(
        (v) => firstOrPrimitive(v, 'string'),
        z.string().optional()
      ),
      folder: z.preprocess(
        (v) => firstOrPrimitive(v, 'string'),
        z.string().optional()
      ),
      path: z.preprocess(
        (v) => firstOrPrimitive(v, 'string'),
        z.string().optional()
      ),
      original_filename: z.preprocess(
        (v) => firstOrPrimitive(v, 'string'),
        z.string().optional()
      ),
    })
    .loose(),
});
registry.register(
  'ConfirmAvatarUploadInput',
  confirmAvatarUploadSchema.shape.body.openapi({
    description:
      'Cloudinary upload result payload used to confirm and persist the avatar image.',
  })
);

const updatePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.preprocess(
      (v) => firstOrPrimitive(v, 'string'),
      z.string().min(1, { message: 'Password is required' })
    ),
    newPassword: z.preprocess(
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
});

registry.register(
  'UpdatePasswordInput',
  updatePasswordSchema.shape.body.openapi({
    description:
      'Current password and new password are required to change the user’s password.',
  })
);

const updateEmailSchema = z.object({
  body: z.object({
    newEmail: z.preprocess(
      (v) => firstOrPrimitive(v, 'string'),
      z.email({ message: 'Invalid email address' })
    ),
    currentPassword: z.preprocess(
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
});

registry.register(
  'UpdateEmailSchema',
  updateEmailSchema.shape.body.openapi({
    description: 'Email Change with Password.',
  })
);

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
export type updatePasswordSchemaType = z.infer<typeof updatePasswordSchema>;

export type updateEmailSchemaSchemaType = z.infer<typeof updateEmailSchema>;

export {
  confirmAvatarUploadSchema,
  generateAvatarUploadUrlSchema,
  updateEmailSchema,
  updatePasswordSchema,
  updateUserSchema,
};

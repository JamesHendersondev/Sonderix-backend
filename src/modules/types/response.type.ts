import { z } from 'zod';

// ============================================================================
// Internal Helpers (Not Exported)
// ============================================================================

const RoleSchema = z.enum(['ADMIN', 'MEMBER']);
const UserStatusSchema = z.enum([
  'ACTIVE',
  'LOCKED',
  'TEMP_LOCKED',
  'DISABLED',
]);

const UserSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  email: z.email(),
  avatarUrl: z.string().nullable(),
  hashedPassword: z.string().nullable(),
  unconfirmedEmail: z.string().nullable(),
  emailVerified: z.coerce.date().nullable(),
  role: RoleSchema,
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  stripeCustomerId: z.string().nullable(),
});

const AdminUserSchema = UserSchema.omit({
  hashedPassword: true,
});

const SanitizedUserSchema = z.object({
  id: z.string(),
  email: z.email(),
  name: z.string().nullable(),
  role: RoleSchema,
  emailVerified: z.coerce.date().nullable(),
  avatarUrl: z.string().nullable(),
});

const DependencyCheckSchema = z.object({
  name: z.enum(['database', 'redis']),
  status: z.string(),
});

const GenerateSignedUploadSchema = z.object({
  signature: z.string(),
  timestamp: z.number(),
  apiKey: z.string(),
  publicId: z.string(),
  folder: z.string(),
  allowedFormats: z.array(z.string()),
});

const SessionDataSchema = z.object({
  id: z.string(),
  ipAddress: z.string(),
  device: z.string().nullable(),
  lastUsedAt: z.coerce.date(),
  isCurrent: z.boolean(),
});

// ============================================================================
// Shared Types (Used in Services/Controllers)
// ============================================================================

export type SanitizedUserType = z.infer<typeof SanitizedUserSchema>;

export type SessionDataType = z.infer<typeof SessionDataSchema>;

// ============================================================================
// Response Schemas (Used in Test Validation)
// ============================================================================

// User Profile
export const ProfileFetchedResponseDataSchema = z.object({
  user: SanitizedUserSchema,
});

export const ProfileUpdateResponseDataSchema = z.object({
  user: SanitizedUserSchema,
});

export const AvatarUploadUrlResponseDataSchema = z.object({
  user: GenerateSignedUploadSchema,
});

export const AvatarUploadConfirmedResponseDataSchema = z.object({
  user: SanitizedUserSchema,
});

// Two-Factor Authentication (TFA)
export const InitiateResponseDataSchema = z.object({
  qrCodeURL: z.url(),
  manualEntryCode: z.string(),
});

export const SetupCompleteResponseDataSchema = z.object({
  recoveryCodes: z.array(z.string()),
});

// Health
export const HealthResponseDataSchema = z.object({
  status: z.string(),
  timestamp: z.string(),
  checks: z.array(DependencyCheckSchema),
});

// Billing
export const CheckoutUrlResponseDataSchema = z.object({
  url: z.url(),
});

// Auth
export const RegisterResponseDataSchema = z.object({
  email: z.email(),
  name: z.string().nullable(),
  role: RoleSchema,
  isEmailVerified: z.boolean(),
});

export type RegisterResponseDataType = z.infer<
  typeof RegisterResponseDataSchema
>;

export const LoginTfaResponseDataSchema = z.object({
  tfaRequired: z.boolean(),
  challengeToken: z.string(),
});

export type LoginTfaResponseDataType = z.infer<
  typeof LoginTfaResponseDataSchema
>;

export const LoginResponseDataSchema = z.object({
  tfaRequired: z.boolean(),
  accessToken: z.string(),
});

export type LoginResponseDataType = z.infer<typeof LoginResponseDataSchema>;

export const TfaVerifiedResponseDataSchema = z.object({
  accessToken: z.string(),
});

export const SessionRefreshedResponseDataSchema = z.object({
  accessToken: z.string(),
});

export const CsrfGenerateResponseDataSchema = z.object({
  csrfToken: z.string(),
});

export const ListSessionsResponseDataSchema = z.object({
  sessions: z.array(SessionDataSchema),
});

// Admin
export const ListUsersResponseDataSchema = z.object({
  data: z.array(UserSchema),
  pagination: z.object({
    totalUsers: z.number().int().nonnegative(),
    totalPages: z.number().int().nonnegative(),
    currentPage: z.number().int().positive(),
    limit: z.number().int().positive(),
  }),
});

export type ListUsersResponseDataType = z.infer<
  typeof ListUsersResponseDataSchema
>;

export const AdminUserResponseDataSchema = z.object({
  user: AdminUserSchema,
});

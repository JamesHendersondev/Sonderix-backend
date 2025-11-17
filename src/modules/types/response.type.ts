import { z } from 'zod';

// ============================================================================
// Enums
// ============================================================================

export const RoleSchema = z.enum(['ADMIN', 'MEMBER']);

export type RoleType = z.infer<typeof RoleSchema>;

// ============================================================================
// Prisma Models
// ============================================================================

export const UserSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  email: z.email(),
  avatarUrl: z.string().nullable(),
  hashedPassword: z.string(),
  unconfirmedEmail: z.string().nullable(),
  emailVerified: z.coerce.date().nullable(),
  role: RoleSchema,
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  stripeCustomerId: z.string().nullable(),
});

export type UserType = z.infer<typeof UserSchema>;

// --

export const SanitizedUserSchema = z.object({
  id: z.string(),
  email: z.email(),
  name: z.string().nullable(),
  role: RoleSchema,
  emailVerified: z.coerce.date().nullable(),
  avatarUrl: z.string().nullable(),
});

export type SanitizedUserType = z.infer<typeof SanitizedUserSchema>;

// ============================================================================
// Health Check
// ============================================================================

export const DependencyCheckSchema = z.object({
  name: z.enum(['database', 'redis']),
  status: z.string(),
  // Add other HealthCheckResult properties as needed
});

export type DependencyCheckType = z.infer<typeof DependencyCheckSchema>;

// ============================================================================
// Storage/Upload
// ============================================================================

export const GenerateSignedUploadSchema = z.object({
  signature: z.string(),
  timestamp: z.number(),
  apiKey: z.string(),
  publicId: z.string(),
  folder: z.string(),
  allowedFormats: z.array(z.string()),
});

export type GenerateSignedUploadType = z.infer<
  typeof GenerateSignedUploadSchema
>;

// ============================================================================
// User Profile Responses
// ============================================================================

export const ProfileFetchedResponseDataSchema = z.object({
  user: SanitizedUserSchema,
});

export type ProfileFetchedResponseDataType = z.infer<
  typeof ProfileFetchedResponseDataSchema
>;

// --

export const ProfileUpdateResponseDataSchema = z.object({
  user: SanitizedUserSchema,
});

export type ProfileUpdateResponseDataType = z.infer<
  typeof ProfileUpdateResponseDataSchema
>;

// --

export const AvatarUploadUrlResponseDataSchema = z.object({
  user: GenerateSignedUploadSchema,
});

export type AvatarUploadUrlResponseDataType = z.infer<
  typeof AvatarUploadUrlResponseDataSchema
>;

// --

export const AvatarUploadConfirmedResponseDataSchema = z.object({
  user: SanitizedUserSchema,
});

export type AvatarUploadConfirmedResponseDataType = z.infer<
  typeof AvatarUploadConfirmedResponseDataSchema
>;

// ============================================================================
// Two-Factor Authentication (TFA)
// ============================================================================

export const InitiateResponseDataSchema = z.object({
  qrCodeURL: z.url(),
  manualEntryCode: z.string(),
});

export type InitiateResponseDataType = z.infer<
  typeof InitiateResponseDataSchema
>;

// --

export const SetupCompleteResponseDataSchema = z.object({
  recoveryCodes: z.array(z.string()),
});

export type SetupCompleteResponseDataType = z.infer<
  typeof SetupCompleteResponseDataSchema
>;

// ============================================================================
// Health
// ============================================================================

export const HealthResponseDataSchema = z.object({
  status: z.string(),
  timestamp: z.string(),
  checks: z.array(DependencyCheckSchema),
});

export type HealthResponseDataType = z.infer<typeof HealthResponseDataSchema>;

// ============================================================================
// Billing
// ============================================================================

export const CheckoutUrlResponseDataSchema = z.object({
  url: z.url(),
});

export type CheckoutUrlResponseDataType = z.infer<
  typeof CheckoutUrlResponseDataSchema
>;

// ============================================================================
// Auth
// ============================================================================

export const RegisterResponseDataSchema = z.object({
  email: z.email(),
  name: z.string().nullable(),
  role: RoleSchema,
  isEmailVerified: z.boolean(),
});

export type RegisterResponseDataType = z.infer<
  typeof RegisterResponseDataSchema
>;

// --

export const LoginTfaResponseDataSchema = z.object({
  tfaRequired: z.boolean(),
  challengeToken: z.string(),
});

export type LoginTfaResponseDataType = z.infer<
  typeof LoginTfaResponseDataSchema
>;

// --

export const LoginResponseDataSchema = z.object({
  tfaRequired: z.boolean(),
  accessToken: z.string(),
});

export type LoginResponseDataType = z.infer<typeof LoginResponseDataSchema>;

// --

export const TfaVerifiedResponseDataSchema = z.object({
  accessToken: z.string(),
});

export type TfaVerifiedResponseDataType = z.infer<
  typeof TfaVerifiedResponseDataSchema
>;

// --

export const SessionRefreshedResponseDataSchema = z.object({
  accessToken: z.string(),
});

export type SessionRefreshedResponseDataType = z.infer<
  typeof SessionRefreshedResponseDataSchema
>;

// --

export const CsrfGenerateResponseDataSchema = z.object({
  csrfToken: z.string(),
});

export type CsrfGenerateResponseDataType = z.infer<
  typeof CsrfGenerateResponseDataSchema
>;

// --

export const SessionDataSchema = z.object({
  id: z.string(),
  ipAddress: z.string().nullable(),
  device: z.string().nullable(),
  lastUsedAt: z.coerce.date(),
  isCurrent: z.boolean(),
});

export type SessionDataType = z.infer<typeof SessionDataSchema>;

// --

export const ListSessionsResponseDataSchema = z.object({
  sessions: z.array(SessionDataSchema),
});

export type ListSessionsResponseDataType = z.infer<
  typeof ListSessionsResponseDataSchema
>;

// ============================================================================
// Admin
// ============================================================================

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

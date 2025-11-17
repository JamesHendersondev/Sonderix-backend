import { z } from 'zod';
import { createAuxiliaryTypeStore, printNode, zodToTs } from 'zod-to-ts';

// ============================================================================
// Enums
// ============================================================================

const RoleSchema = z.enum(['ADMIN', 'MEMBER']);

// ============================================================================
// Prisma Models
// ============================================================================

const UserSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  email: z.email(),
  avatarUrl: z.string().nullable(),
  hashedPassword: z.string(),
  unconfirmedEmail: z.string().nullable(),
  emailVerified: z.date().nullable(),
  role: RoleSchema,
  createdAt: z.date(),
  updatedAt: z.date(),
  stripeCustomerId: z.string().nullable(),
});

const SanitizedUserSchema = UserSchema.pick({
  id: true,
  email: true,
  name: true,
  role: true,
  emailVerified: true,
  avatarUrl: true,
});

// ============================================================================
// Health Check
// ============================================================================

const DependencyCheckSchema = z.object({
  name: z.enum(['database', 'redis']),
  status: z.string(),
  // Add other HealthCheckResult properties as needed
});

// ============================================================================
// Storage/Upload
// ============================================================================

const GenerateSignedUploadSchema = z.object({
  signature: z.string(),
  timestamp: z.number(),
  apiKey: z.string(),
  publicId: z.string(),
  folder: z.string(),
  allowedFormats: z.array(z.string()),
});

// ============================================================================
// User Profile Responses
// ============================================================================

const ProfileFetchedResponseDataSchema = z.object({
  user: SanitizedUserSchema,
});

const ProfileUpdateResponseDataSchema = z.object({
  user: SanitizedUserSchema,
});

const AvatarUploadUrlResponseDataSchema = z.object({
  user: GenerateSignedUploadSchema,
});

const AvatarUploadConfirmedResponseDataSchema = z.object({
  user: SanitizedUserSchema,
});

// ============================================================================
// Two-Factor Authentication (TFA)
// ============================================================================

const InitiateResponseDataSchema = z.object({
  qrCodeURL: z.url(),
  manualEntryCode: z.string(),
});

const SetupCompleteResponseDataSchema = z.object({
  recoveryCodes: z.array(z.string()),
});

// ============================================================================
// Health
// ============================================================================

const HealthResponseDataSchema = z.object({
  status: z.string(),
  timestamp: z.string(),
  checks: z.array(DependencyCheckSchema),
});

// ============================================================================
// Billing
// ============================================================================

const CheckoutUrlResponseDataSchema = z.object({
  url: z.url(),
});

// ============================================================================
// Auth
// ============================================================================

const RegisterResponseDataSchema = z.object({
  email: z.email(),
  name: z.string().nullable(),
  role: RoleSchema,
  isEmailVerified: z.boolean(),
});

const LoginTfaResponseDataSchema = z.object({
  tfaRequired: z.boolean(),
  challengeToken: z.string(),
});

const LoginResponseDataSchema = z.object({
  tfaRequired: z.boolean(),
  accessToken: z.string(),
});

const TfaVerifiedResponseDataSchema = z.object({
  accessToken: z.string(),
});

const SessionRefreshedResponseDataSchema = z.object({
  accessToken: z.string(),
});

const CsrfGenerateResponseDataSchema = z.object({
  csrfToken: z.string(),
});

const SessionDataSchema = z.object({
  id: z.string(),
  ipAddress: z.string().nullable(),
  device: z.string().nullable(),
  lastUsedAt: z.date(),
  isCurrent: z.boolean(),
});

const ListSessionsResponseDataSchema = z.object({
  sessions: z.array(SessionDataSchema),
});

// ============================================================================
// Admin
// ============================================================================

const ListUsersResponseDataSchema = z.object({
  data: z.array(UserSchema),
  pagination: z.object({
    totalUsers: z.number().int().nonnegative(),
    totalPages: z.number().int().nonnegative(),
    currentPage: z.number().int().positive(),
    limit: z.number().int().positive(),
  }),
});

// ============================================================================
// Helper function to create schema object with type and schema
// ============================================================================

const createSchemaObject = <T extends z.ZodType>(schema: T) => {
  const { node } = zodToTs(schema, {
    auxiliaryTypeStore: createAuxiliaryTypeStore(),
  });
  const typeString = printNode(node);

  return {
    schema,
    type: typeString,
    infer: null as z.infer<T>,
  };
};

// ============================================================================
// Exported Schema Objects - Access both schema and type
// ============================================================================

export const Role = createSchemaObject(RoleSchema);
export const User = createSchemaObject(UserSchema);
export const SanitizedUser = createSchemaObject(SanitizedUserSchema);
export const DependencyCheck = createSchemaObject(DependencyCheckSchema);
export const GenerateSignedUploadType = createSchemaObject(
  GenerateSignedUploadSchema
);
export const ProfileFetchedResponseData = createSchemaObject(
  ProfileFetchedResponseDataSchema
);
export const ProfileUpdateResponseData = createSchemaObject(
  ProfileUpdateResponseDataSchema
);
export const AvatarUploadUrlResponseData = createSchemaObject(
  AvatarUploadUrlResponseDataSchema
);
export const AvatarUploadConfirmedResponseData = createSchemaObject(
  AvatarUploadConfirmedResponseDataSchema
);
export const InitiateResponseData = createSchemaObject(
  InitiateResponseDataSchema
);
export const SetupCompleteResponseData = createSchemaObject(
  SetupCompleteResponseDataSchema
);
export const HealthResponseData = createSchemaObject(HealthResponseDataSchema);
export const CheckoutUrlResponseData = createSchemaObject(
  CheckoutUrlResponseDataSchema
);
export const RegisterResponseData = createSchemaObject(
  RegisterResponseDataSchema
);
export const LoginTfaResponseData = createSchemaObject(
  LoginTfaResponseDataSchema
);
export const LoginResponseData = createSchemaObject(LoginResponseDataSchema);
export const TfaVerifiedResponseData = createSchemaObject(
  TfaVerifiedResponseDataSchema
);
export const SessionRefreshedResponseData = createSchemaObject(
  SessionRefreshedResponseDataSchema
);
export const CsrfGenerateResponseData = createSchemaObject(
  CsrfGenerateResponseDataSchema
);
export const SessionData = createSchemaObject(SessionDataSchema);
export const ListSessionsResponseData = createSchemaObject(
  ListSessionsResponseDataSchema
);
export const ListUsersResponseData = createSchemaObject(
  ListUsersResponseDataSchema
);

// ============================================================================
// Type Exports for direct usage
// ============================================================================

export type RoleType = z.infer<typeof RoleSchema>;
export type UserType = z.infer<typeof UserSchema>;
export type SanitizedUserType = z.infer<typeof SanitizedUserSchema>;
export type DependencyCheckType = z.infer<typeof DependencyCheckSchema>;
export type GenerateSignedUploadTypeType = z.infer<
  typeof GenerateSignedUploadSchema
>;
export type ProfileFetchedResponseDataType = z.infer<
  typeof ProfileFetchedResponseDataSchema
>;
export type ProfileUpdateResponseDataType = z.infer<
  typeof ProfileUpdateResponseDataSchema
>;
export type AvatarUploadUrlResponseDataType = z.infer<
  typeof AvatarUploadUrlResponseDataSchema
>;
export type AvatarUploadConfirmedResponseDataType = z.infer<
  typeof AvatarUploadConfirmedResponseDataSchema
>;
export type InitiateResponseDataType = z.infer<
  typeof InitiateResponseDataSchema
>;
export type SetupCompleteResponseDataType = z.infer<
  typeof SetupCompleteResponseDataSchema
>;
export type HealthResponseDataType = z.infer<typeof HealthResponseDataSchema>;
export type CheckoutUrlResponseDataType = z.infer<
  typeof CheckoutUrlResponseDataSchema
>;
export type RegisterResponseDataType = z.infer<
  typeof RegisterResponseDataSchema
>;
export type LoginTfaResponseDataType = z.infer<
  typeof LoginTfaResponseDataSchema
>;
export type LoginResponseDataType = z.infer<typeof LoginResponseDataSchema>;
export type TfaVerifiedResponseDataType = z.infer<
  typeof TfaVerifiedResponseDataSchema
>;
export type SessionRefreshedResponseDataType = z.infer<
  typeof SessionRefreshedResponseDataSchema
>;
export type CsrfGenerateResponseDataType = z.infer<
  typeof CsrfGenerateResponseDataSchema
>;
export type SessionDataType = z.infer<typeof SessionDataSchema>;
export type ListSessionsResponseDataType = z.infer<
  typeof ListSessionsResponseDataSchema
>;
export type ListUsersResponseDataType = z.infer<
  typeof ListUsersResponseDataSchema
>;

import type { Role, User } from '@prisma/client';

import type { DependencyCheck } from '@/modules/health/health.controller';
import type { GenerateSignedUploadType } from '@/shared/utils/storage/providers/cloudinary';

import type { SanitizedUser } from '../auth/auth.types';

// User

export type ProfileFetchedResponseData = { user: SanitizedUser };

export type ProfileUpdateResponseData = { user: SanitizedUser };

export type AvatarUploadUrlResponseData = { user: GenerateSignedUploadType };

export type AvatarUploadConfirmedResponseData = { user: SanitizedUser };

// TFA

export interface InitiateResponseData {
  qrCodeURL: string;
  manualEntryCode: string;
}

export interface SetupCompleteResponseData {
  recoveryCodes: string[];
}

// Health

export interface HealthResponseData {
  status: string;
  timestamp: string;
  checks: DependencyCheck[];
}

// Billing

export interface CheckoutUrlResponseData {
  url: string;
}

// Auth

export interface RegisterResponseData {
  email: string;
  name: string | null;
  role: Role;
  isEmailVerified: boolean;
}

export interface LoginTfaResponseData {
  tfaRequired: boolean;
  challengeToken: string;
}

export interface LoginResponseData {
  tfaRequired: boolean;
  accessToken: string;
}

export interface TfaVerifiedResponseData {
  accessToken: string;
}

export interface SessionRefreshedResponseData {
  accessToken: string;
}

export interface CsrfGenerateResponseData {
  csrfToken: string;
}

export type SessionData = {
  id: string;
  ipAddress: string | null;
  device: string | null;
  lastUsedAt: Date;
  isCurrent: boolean;
};

export type ListSessionsResponseData = {
  sessions: SessionData[];
};

// Admin

export interface ListUsersResponseData {
  data: User[];
  pagination: {
    totalUsers: number;
    totalPages: number;
    currentPage: number;
    limit: number;
  };
}

// Response Type

import type { GenerateSignedUploadType } from '@/shared/utils/storage/providers/cloudinary';

import type { SanitizedUser } from '../auth/auth.types';

export type ProfileFetchedResponseData = SanitizedUser;

export type ProfileUpdateResponseData = SanitizedUser;

export type AvatarUploadUrlResponseData = GenerateSignedUploadType;

export type AvatarUploadConfirmedResponseData = SanitizedUser;

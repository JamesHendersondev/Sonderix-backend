// Response Type

import type { GenerateSignedUploadType } from '@/shared/utils/storage/providers/cloudinary';

import type { SanitizedUser } from '../auth/auth.types';

export type ProfileFetchedResponseData = { user: SanitizedUser };

export type ProfileUpdateResponseData = { user: SanitizedUser };

export type AvatarUploadUrlResponseData = { user: GenerateSignedUploadType };

export type AvatarUploadConfirmedResponseData = { user: SanitizedUser };

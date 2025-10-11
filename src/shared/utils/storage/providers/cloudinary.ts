import { timingSafeEqual } from 'node:crypto';
import { env } from '@/config/env';
import { cloudinary } from '@/lib/storage';

export type GenerateSignedUploadType = {
  signature: string;
  timestamp: number;
  apiKey: string;
  publicId: string;
  folder: string;
  allowedFormats: string[];
};

type UploadVerificationPayload = {
  public_id: string;
  version: number | string;
  signature: string;
};

const generateSignedUploadParams = async (
  publicId: string,
  allowedFormats: string[]
): Promise<GenerateSignedUploadType> => {
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = 'user_avatars';

  const signature = await cloudinary.utils.api_sign_request(
    {
      public_id: publicId,
      timestamp,
      folder,
      allowed_formats: allowedFormats,
    },
    env.CLOUDINARY_API_SECRET
  );

  return {
    signature,
    timestamp,
    apiKey: env.CLOUDINARY_API_KEY,
    publicId,
    folder,
    allowedFormats,
  };
};

const verifyUploadResponse = async (
  payload: UploadVerificationPayload
): Promise<boolean> => {
  const expectedSignature = await cloudinary.utils.api_sign_request(
    {
      public_id: payload.public_id,
      version: String(payload.version),
    },
    env.CLOUDINARY_API_SECRET
  );

  const provided = Buffer.from(payload.signature);
  const expected = Buffer.from(expectedSignature);

  if (provided.length !== expected.length) {
    return false;
  }

  return timingSafeEqual(provided, expected);
};

const deleteAsset = async (publicId: string): Promise<void> => {
  await cloudinary.uploader.destroy(publicId);
};

export { generateSignedUploadParams, verifyUploadResponse, deleteAsset };

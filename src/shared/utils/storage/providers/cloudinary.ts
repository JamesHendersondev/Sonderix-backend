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

export type CloudinaryResourceDetails = {
  publicId: string;
  assetId: string;
  bytes: number;
  format?: string;
  secureUrl: string;
  version: number;
};

const generateSignedUploadParams = async (
  publicId: string,
  allowedFormats: string[]
): Promise<GenerateSignedUploadType> => {
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = 'user_avatars';

  const paramsToSign = {
    public_id: publicId,
    timestamp,
    folder,
  };

  const signature = await cloudinary.utils.api_sign_request(
    paramsToSign,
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

const getAssetDetails = async (
  publicId: string
): Promise<CloudinaryResourceDetails> => {
  const resource = (await cloudinary.api.resource(publicId, {
    resource_type: 'image',
    type: 'upload',
  })) as {
    public_id: string;
    asset_id: string;
    bytes: number;
    format?: string;
    secure_url: string;
    version: number;
  };

  return {
    publicId: resource.public_id,
    assetId: resource.asset_id,
    bytes: resource.bytes,
    format: resource.format,
    secureUrl: resource.secure_url,
    version: resource.version,
  };
};

export {
  generateSignedUploadParams,
  verifyUploadResponse,
  deleteAsset,
  getAssetDetails,
};

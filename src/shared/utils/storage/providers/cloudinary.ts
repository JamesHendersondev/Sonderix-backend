import { env } from '@/config/env';
import { cloudinary } from '@/lib/storage';

export type GenerateSignedUploadType = {
  signature: string;
  timestamp: number;
  apiKey: string;
  publicId: string;
  folder: string;
};

const generateSignedUploadParams = async (
  publicId: string
): Promise<GenerateSignedUploadType> => {
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = 'user_avatars';

  const signature = await cloudinary.utils.api_sign_request(
    {
      public_id: publicId,
      timestamp,
      folder,
    },
    env.CLOUDINARY_API_SECRET
  );
  return {
    signature,
    timestamp,
    apiKey: env.CLOUDINARY_API_KEY,
    publicId,
    folder,
  };
};

export { generateSignedUploadParams };

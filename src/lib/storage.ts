import type { ConfigOptions } from 'cloudinary';
import { v2 as cloudinary } from 'cloudinary';

import { env } from '@/config/env';

const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } =
  env;

const config: ConfigOptions = {
  cloud_name: CLOUDINARY_CLOUD_NAME,
  api_key: CLOUDINARY_API_KEY,
  api_secret: CLOUDINARY_API_SECRET,
  secure: true,
};

cloudinary.config(config);

export { cloudinary };

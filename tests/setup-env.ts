process.env.AUTH_POINT = '1000';
process.env.API_POINT = '1000';

import { loadEnvFile } from '@/config/envLoader';

loadEnvFile({ env: 'test' });

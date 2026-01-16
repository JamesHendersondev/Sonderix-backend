import { z } from 'zod';

import { loadEnvFile } from '@/config/envLoader';

loadEnvFile();

const isTestEnv = process.env.NODE_ENV === 'test';

if (isTestEnv) {
  // Provide deterministic Stripe placeholders so CI/test runs don't fail validation
  process.env.STRIPE_SECRET_KEY ??= 'sk_test_placeholder';
  process.env.STRIPE_WEBHOOK_SECRET ??= 'whsec_test_placeholder';
  process.env.STRIPE_PRODUCT_ID ??= 'prod_test_placeholder';
  process.env.STRIPE_PRO_PLAN_PRICE_ID ??= 'price_pro_test_placeholder';
  process.env.STRIPE_ENTERPRISE_PLAN_PRICE_ID ??=
    'price_enterprise_test_placeholder';

  // Google Placeholders for testing
  process.env.GOOGLE_CLIENT_ID ??= 'google_client_id_placeholder';
  process.env.GOOGLE_CLIENT_SECRET ??= 'google_client_secret_placeholder';
  process.env.GOOGLE_CALLBACK_URL ??=
    'http://localhost:3000/api/v1/auth/google/callback';
}

const envSchema = z.object({
  // ==================== APPLICATION CORE ====================
  NODE_ENV: z.enum(['development', 'production', 'test']),
  PORT: z.coerce
    .number()
    .int()
    .positive('PORT must be a positive number')
    .max(65535, 'PORT must be less than or equal to 65535')
    .default(8000), // CHANGED: Default to 8000
  LOG_LEVEL: z
    .enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal'])
    .default('info'),
  LOG_ERRORS: z.coerce.boolean().default(false),
  GRACEFUL_SHUTDOWN_TIMEOUT: z.coerce.number().int().nonnegative(),
  DEFAULT_BASE_PATH: z.string().default('/api/v1'),
  TEST_DEFAULT_BASE_PATH: z.string().default('/api/v1'),
  REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(20000),

  // ==================== FRONTEND & CORS ====================
  FRONTEND_URL: z.url({ message: 'FRONTEND_URL must be a valid URL' }),
  CORS_ORIGIN: z.url({ message: 'CORS_ORIGIN must be a valid URL' }).optional(),

  // ==================== DATABASE & INFRASTRUCTURE ====================
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, {
    message: 'DATABASE_URL must start with postgres:// or postgresql://',
  }),
  REDIS_URL: z.string().regex(/^redis(s)?:\/\//, {
    message: 'REDIS_URL must start with redis:// or rediss://',
  }),

  // ==================== SECURITY & ENCRYPTION ====================
  ENCRYPTION_KEY: z
    .string()
    .length(64, {
      message: 'ENCRYPTION_KEY must be exactly 64 characters long',
    })
    .regex(/^[\dA-Fa-f]+$/, {
      message: 'ENCRYPTION_KEY must be a valid hexadecimal string',
    }),

  // ==================== AUTHENTICATION (JWT) ====================
  AUTH_ISSUER: z.string().min(1, { message: 'AUTH_ISSUER is required' }),
  AUTH_AUDIENCE: z.string().min(1, { message: 'AUTH_AUDIENCE is required' }),
  JWT_ALG: z.enum(['RS256', 'RS384', 'RS512']).default('RS256'),
  JWT_KID: z.string().min(1, { message: 'JWT_KID is required' }),
  JWT_PRIVATE_KEY_PEM_BASE64: z
    .string()
    .min(1, { message: 'JWT_PRIVATE_KEY_PEM_BASE64 is required' }),
  JWT_PUBLIC_KEY_PEM_BASE64: z
    .string()
    .min(1, { message: 'JWT_PUBLIC_KEY_PEM_BASE64 is required' }),
  ACCESS_TOKEN_TTL: z.coerce
    .number()
    .int()
    .positive({ message: 'ACCESS_TOKEN_TTL must be a positive number' })
    .default(600),
  REFRESH_TOKEN_ABSOLUTE_TTL: z.coerce
    .number()
    .int()
    .positive({
      message: 'REFRESH_TOKEN_ABSOLUTE_TTL must be a positive number',
    })
    .default(2592000),
  REFRESH_TOKEN_IDLE_TTL: z.coerce
    .number()
    .int()
    .positive({ message: 'REFRESH_TOKEN_IDLE_TTL must be a positive number' })
    .default(1209600),
  REFRESH_TOKEN_PEPPER: z.string().min(32, {
    message: 'REFRESH_TOKEN_PEPPER must be at least 32 characters long',
  }),

  // ==================== COOKIES ====================
  COOKIE_REFRESH_NAME: z.string().default('refresh_token'),
  COOKIE_DOMAIN: z.string().min(1, { message: 'COOKIE_DOMAIN is required' }),
  COOKIE_SECURE: z.coerce.boolean().default(true),
  COOKIE_SAMESITE: z.enum(['strict', 'lax', 'none']).default('lax'),
  COOKIE_REFRESH_PATH: z.string(),

  // ==================== ADMIN SEEDING ====================
  ADMIN_EMAIL: z.email({
    message: 'ADMIN_EMAIL must be a valid email address',
  }),
  ADMIN_PASSWORD: z
    .string()
    .min(12, { message: 'ADMIN_PASSWORD must be at least 12 characters long' }),

  // ==================== RATE LIMITING & POLICIES ====================
  GLOBAL_POINT: z.coerce.number().int().positive().default(1000),
  AUTH_POINT: z.coerce.number().int().positive().default(10),
  IDENTITY_POINT: z.coerce.number().int().positive().default(100),
  SENSITIVE_POINT: z.coerce.number().int().positive().default(5),
  SENSITIVE_ACTION_POINT: z.coerce.number().int().positive().default(5),
  USER_MAX_LOGIN_COUNT: z.coerce.number().int().positive().default(5),

  // ==================== EMAIL (SMTP) ====================
  SMTP_HOST: z.string().min(1, 'SMTP_HOST is required'),
  SMTP_PORT: z.preprocess(
    (val) => {
      if (val === undefined || val === null) return undefined;
      if (typeof val === 'string' && val.trim() === '') return undefined;
      return Number(val);
    },
    z
      .number()
      .int()
      .positive({ message: 'SMTP_PORT must be a positive number' })
  ),
  SMTP_SECURE: z.coerce.boolean().default(true),
  SMTP_USER: z.string().min(1, 'SMTP_USER is required'),
  SMTP_PASS: z.string().min(1, 'SMTP_PASS is required'),
  SMTP_FROM: z.string().min(1, 'SMTP_FROM is required'),

  // Optional fallback SMTP
  SMTP_FALLBACK_HOST: z.string().optional(),
  SMTP_FALLBACK_PORT: z.preprocess((val) => {
    if (val === undefined || val === null) return undefined;
    if (typeof val === 'string' && val.trim() === '') return undefined;
    return Number(val);
  }, z.number().int().positive().optional()),
  SMTP_FALLBACK_SECURE: z.preprocess((val) => {
    if (val === undefined || val === null) return undefined;
    if (typeof val === 'boolean') return val;
    if (typeof val === 'string') {
      const s = val.trim();
      if (s === '') return undefined;
      const low = s.toLowerCase();
      if (low === 'true' || low === '1') return true;
      if (low === 'false' || low === '0') return false;
    }
    return val;
  }, z.boolean().optional()),
  SMTP_FALLBACK_USER: z.string().optional(),
  SMTP_FALLBACK_PASS: z.string().optional(),

  // ==================== BILLING (STRIPE) ====================
  STRIPE_SECRET_KEY: z.string().min(1, {
    message: 'STRIPE_SECRET_KEY must be provided',
  }),
  STRIPE_WEBHOOK_SECRET: z.string().min(1, {
    message: 'STRIPE_WEBHOOK_SECRET must be provided',
  }),
  STRIPE_PRODUCT_ID: z.string().min(1, {
    message: 'STRIPE_PRODUCT_ID must be provided',
  }),
  STRIPE_PRO_PLAN_PRICE_ID: z.string().min(1, {
    message: 'STRIPE_PRO_PLAN_PRICE_ID must be provided',
  }),
  STRIPE_ENTERPRISE_PLAN_PRICE_ID: z.string().min(1, {
    message: 'STRIPE_ENTERPRISE_PLAN_PRICE_ID must be provided',
  }),

  // ==================== STORAGE (CLOUDINARY) ====================
  CLOUDINARY_CLOUD_NAME: z.string().min(1, {
    message: 'CLOUDINARY_CLOUD_NAME must be provided',
  }),
  CLOUDINARY_API_KEY: z.string().min(1, {
    message: 'CLOUDINARY_API_KEY must be provided',
  }),
  CLOUDINARY_API_SECRET: z.string().min(1, {
    message: 'CLOUDINARY_API_SECRET must be provided',
  }),

  // ==================== OAUTH (GOOGLE) ====================
  GOOGLE_CLIENT_ID: z.string().min(1, {
    message: 'GOOGLE_CLIENT_ID must be provided',
  }),
  GOOGLE_CLIENT_SECRET: z.string().min(1, {
    message: 'GOOGLE_CLIENT_SECRET must be provided',
  }),
  GOOGLE_CALLBACK_URL: z.url({
    message: 'GOOGLE_CALLBACK_URL must be a valid URL',
  }),

  // ==================== OBSERVABILITY ====================
  OTEL_EXPORTER_OTLP_ENDPOINT: z
    .url({
      message: 'OTEL_EXPORTER_OTLP_ENDPOINT must be a valid URL',
    })
    .optional()
    .default('http://localhost:4318/v1/traces'),

  OTEL_EXPORTER_OTLP_HEADERS: z.string().optional(),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error('Invalid environment variables:');
  const treeified = z.treeifyError(parsedEnv.error);
  console.error(JSON.stringify(treeified, null, 2));
  throw new Error('Invalid environment variables.');
}

export const env = parsedEnv.data;

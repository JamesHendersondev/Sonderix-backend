import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

const nodeEnv = process.env.NODE_ENV ?? 'development';
const isCi = process.env.CI === 'true';
process.env.NODE_ENV = nodeEnv;

const projectRoot = process.cwd();

const envFiles: Array<{ file: string; override: boolean }> = [
  { file: '.env', override: false },
];

if (nodeEnv !== 'test') {
  envFiles.push({ file: '.env.local', override: true });
}

const envSpecificOverride = nodeEnv === 'test' && isCi ? false : true;

envFiles.push(
  { file: `.env.${nodeEnv}`, override: envSpecificOverride },
  { file: `.env.${nodeEnv}.local`, override: envSpecificOverride }
);

for (const { file, override } of envFiles) {
  const filePath = path.resolve(projectRoot, file);
  if (fs.existsSync(filePath)) {
    dotenv.config({ path: filePath, override });
  }
}

const testDefaults: Record<string, string> =
  nodeEnv === 'test'
    ? {
        JWT_SECRET: 'test_jwt_secret_that_is_long_enough_123456',
        ADMIN_EMAIL: 'admin@example.com',
        ADMIN_PASSWORD: 'change-me-in-production',
        ENCRYPTION_KEY: 'test_encryption_key_that_is_long_enough_123456',
        DATABASE_URL:
          'postgres://postgres:postgres@localhost:5432/sonderix_test',
        REDIS_URL: 'redis://localhost:6379',
        STRIPE_SECRET_KEY: 'sk_test_dummy',
        STRIPE_PRODUCT_ID: 'prod_dummy',
        STRIPE_PRO_PLAN_PRICE_ID: 'price_dummy_pro',
        STRIPE_ENTERPRISE_PLAN_PRICE_ID: 'price_dummy_enterprise',
        CORS_ORIGIN: 'http://localhost:3000',
        GRACEFUL_SHUTDOWN_TIMEOUT: '15000',
        FRONTEND_URL: 'http://localhost:3000',
        SMTP_HOST: 'localhost',
        SMTP_PORT: '1025',
        SMTP_SECURE: 'false',
        SMTP_USER: 'user',
        SMTP_PASS: 'pass',
        SMTP_FROM: 'Sonderix Test <test@example.com>',
      }
    : {};

const rawEnv = { ...testDefaults, ...process.env };

const envSchema = z.object({
  // Application Environment
  NODE_ENV: z.enum(['development', 'production', 'test']),
  PORT: z.coerce
    .number()
    .int()
    .positive('PORT must be a positive number')
    .max(65535, 'PORT must be less than or equal to 65535')
    .default(3000),
  LOG_LEVEL: z
    .enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal'])
    .default('info'),

  // Security & Authentication
  JWT_SECRET: z
    .string()
    .min(32, { message: 'JWT_SECRET must be at least 32 characters long' }),
  JWT_ACCESS_TOKEN_EXPIRES_IN: z.string().default('15m'),

  ADMIN_EMAIL: z
    .string()
    .email({ message: 'ADMIN_EMAIL must be a valid email address' }),
  ADMIN_PASSWORD: z
    .string()
    .min(12, { message: 'ADMIN_PASSWORD must be at least 12 characters long' }),

  // Crypto Package Encryption Secret
  ENCRYPTION_KEY: z
    .string()
    .min(32, { message: 'JWT_SECRET must be at least 32 characters long' }),

  // External Services
  DATABASE_URL: z
    .string()
    .refine(
      (value) =>
        value.startsWith('postgres://') || value.startsWith('postgresql://'),
      {
        message: 'DATABASE_URL must be a valid PostgreSQL connection string',
      }
    ),

  REDIS_URL: z
    .string()
    .refine(
      (value) => value.startsWith('redis://') || value.startsWith('rediss://'),
      {
        message: 'REDIS_URL must be a valid Redis connection string',
      }
    ),
  STRIPE_SECRET_KEY: z.string().min(1, {
    message: 'STRIPE_SECRET_KEY must be provided',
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

  // CORS
  CORS_ORIGIN: z.string().url({ message: 'CORS_ORIGIN must be a valid URL' }),

  // Server Close Delay
  // this can be provided as a string in env, we coerce to number
  GRACEFUL_SHUTDOWN_TIMEOUT: z.coerce.number().int().nonnegative(),

  // Frontend URL
  FRONTEND_URL: z.string().url({ message: 'FRONTEND_URL must be a valid URL' }),

  // Console Log Errors
  // coerce from string like "true" or "false" into boolean
  LOG_ERRORS: z.coerce.boolean().default(false),

  // Primary SMTP configuration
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
});

const parsedEnv = envSchema.safeParse(rawEnv);

if (!parsedEnv.success) {
  console.error('Invalid environment variables:');
  console.error(JSON.stringify(parsedEnv.error.flatten().fieldErrors, null, 2));
  throw new Error('Invalid environment variables.');
}

export const env = parsedEnv.data;

import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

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

  // External Services
  DATABASE_URL: z.string().startsWith('postgresql://', {
    message: 'DATABASE_URL must be a valid PostgreSQL connection string',
  }),

  REDIS_URL: z.string().startsWith('redis://', {
    message: 'REDIS_URL must be a valid Redis connection string',
  }),

  // CORS
  CORS_ORIGIN: z.string().url({ message: 'CORS_ORIGIN must be a valid URL' }),

  // Server Close Delay
  GRACEFUL_SHUTDOWN_TIMEOUT: z.number().int().nonnegative(),

  // Frontend URL
  FRONTEND_URL: z.string().url({ message: 'FRONTEND_URL must be a valid URL' }),

  // Console Log Errors
  LOG_ERRORS: z.boolean().default(false),

  // Primary SMTP configuration
  SMTP_HOST: z.string().min(1, 'SMTP_HOST is required'),
  SMTP_PORT: z
    .string()
    .transform(Number)
    .refine((val) => val > 0, 'SMTP_PORT must be a positive number'),
  SMTP_SECURE: z.boolean().default(true),
  SMTP_USER: z.string().min(1, 'SMTP_USER is required'),
  SMTP_PASS: z.string().min(1, 'SMTP_PASS is required'),
  SMTP_FROM: z.string().min(1, 'SMTP_FROM is required'),

  // Optional fallback SMTP
  SMTP_FALLBACK_HOST: z.string().optional(),
  SMTP_FALLBACK_PORT: z
    .string()
    .transform((val) => (val ? Number(val) : undefined))
    .optional(),
  SMTP_FALLBACK_SECURE: z.boolean().optional(),
  SMTP_FALLBACK_USER: z.string().optional(),
  SMTP_FALLBACK_PASS: z.string().optional(),
});

const parsedEnv = envSchema.safeParse(process.env);

// for the development and for right now we will disable this.
// We will Enable this once we needed. This will enabled on production.
//
//----------------------------------------------------------
//
//if (!parsedEnv.success) {
//  console.error(
//    'Invalid environment variables:',
//    parsedEnv.error.flatten().fieldErrors
//  );
//  throw new Error('Invalid environment variables.');
//}

void parsedEnv.data;

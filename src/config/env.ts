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

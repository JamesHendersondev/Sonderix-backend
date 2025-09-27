import { env } from '@/config/env';

type NodeEnv = typeof env.NODE_ENV;

const FRONTEND_BASE_URLS: Record<NodeEnv, string> = {
  development: 'http://localhost:3001',
  test: 'http://localhost:3001',
  production: 'https://app.sonderix.com',
};

export const FRONTEND_BASE_URL =
  FRONTEND_BASE_URLS[env.NODE_ENV] ?? FRONTEND_BASE_URLS.development;

export const FRONTEND_ROUTES = {
  verifyEmail: (token: string) =>
    `${FRONTEND_BASE_URL}/verify-email?token=${token}`,

  resetPassword: (token: string) =>
    `${FRONTEND_BASE_URL}/reset-password?token=${token}`,

  billingSuccess: `${FRONTEND_BASE_URL}/billing/success?session_id={CHECKOUT_SESSION_ID}`,

  billingCancel: `${FRONTEND_BASE_URL}/dashboard`,
} as const;

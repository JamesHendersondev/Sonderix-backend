import type { Application } from 'express';
import type { Test } from 'supertest';
import supertest from 'supertest';

import app from '@/app';

import type {
  EndpointConfig,
  EndpointKey,
  ResolvedEndpoint,
} from './request.type';

const defaultApp: Application | null = app;

const ENDPOINT_MAP = {
  'account.forgotPassword': {
    path: '/account/forgot-password',
    method: 'POST',
  },
  'account.resetPassword': { path: '/account/reset-password', method: 'POST' },

  'admin.listUsers': { path: '/admin/users', method: 'GET' },

  'auth.register': { path: '/auth/register', method: 'POST' },
  'auth.verifyEmail': { path: '/auth/verify-email', method: 'GET' },
  'auth.login': { path: '/auth/login', method: 'POST' },
  'auth.verify2fa': { path: '/auth/verify-2fa', method: 'POST' },
  'auth.resendVerification': {
    path: '/auth/resend-verification',
    method: 'POST',
  },
  'auth.refresh': { path: '/auth/refresh', method: 'POST' },
  'auth.csrfToken': { path: '/auth/csrf-token', method: 'GET' },
  'auth.logout': { path: '/auth/logout', method: 'POST' },
  'auth.sessions': { path: '/auth/sessions', method: 'GET' },
  'auth.deleteSession': { path: '/auth/sessions/:sessionId', method: 'DELETE' },
  'auth.deleteOtherSessions': { path: '/auth/sessions/others', method: 'POST' },

  'billing.createCheckoutSession': {
    path: '/billing/create-checkout-session',
    method: 'POST',
  },
  'billing.proFeature': { path: '/billing/pro-feature', method: 'GET' },

  'tfa.setup': { path: '/tfa/setup', method: 'POST' },
  'tfa.enable': { path: '/tfa/enable', method: 'POST' },

  'users.me': { path: '/users/me', method: 'GET' },
  'users.updateMe': { path: '/users/me', method: 'PATCH' },
  'users.avatarUploadUrl': {
    path: '/users/me/avatar-upload-url',
    method: 'POST',
  },
  'users.avatarConfirm': { path: '/users/me/avatar', method: 'POST' },
  'users.changePassword': { path: '/users/me/password', method: 'PATCH' },
  'users.changeEmail': { path: '/users/me/email', method: 'POST' },

  'global.health': { path: '/health', method: 'GET' },
} as const;

const getEndpointConfig = (key: string): EndpointConfig | undefined => {
  if (Object.prototype.hasOwnProperty.call(ENDPOINT_MAP, key)) {
    const config = ENDPOINT_MAP[key as EndpointKey];
    return config;
  }
  return undefined;
};

const normalizePath = (basePath: string, route: string): string => {
  const base = basePath.replace(/\/+$/, '');
  const path = route.replace(/^\/+/, '');
  return `${base}/${path}`;
};

const resolveEndpoint = (
  shorthand: string,
  param: string | null = null
): ResolvedEndpoint => {
  if (shorthand.startsWith('/')) {
    return { path: shorthand, method: null };
  }

  const config = getEndpointConfig(shorthand);
  if (config) {
    let path = config.path;
    if (param && path.includes(':')) {
      path = path.replace(/:\w+/, param);
    }
    return { path, method: config.method };
  }

  return { path: `/${shorthand.replaceAll('.', '/')}`, method: null };
};

const getAgent = (app: Application | null): ReturnType<typeof supertest> => {
  const targetApp = app || defaultApp;

  if (!targetApp) {
    throw new Error(
      'Application instance is required. Ensure your Express app is initialized or pass it to request(app)'
    );
  }

  return supertest(targetApp);
};

interface LogRequestOptions {
  req: Test;
  method: string | null;
  endpoint: string;
  fullPath: string;
  basePath: string;
  headers?: Record<string, string>;
  query?: unknown;
  body?: unknown;
  param?: string | null;
}

const attachRequestLogger = ({
  req,
  method,
  endpoint,
  fullPath,
  basePath,
  headers = {},
  query,
  body,
  param = null,
}: LogRequestOptions) => {
  const originalEnd = req.end.bind(req);

  req.end = ((
    callback?: (err: Error, res: supertest.Response) => void
  ): Test => {
    console.log('\n' + '='.repeat(80));
    console.log('📤 OUTGOING REQUEST');
    console.log('='.repeat(80));
    console.log(`🔹 Method:    ${method}`);
    console.log(
      `🔹 Endpoint:  ${endpoint}${param ? ` (param: ${param})` : ''}`
    );
    console.log(`🔹 Full URL:  ${fullPath}`);
    console.log(`🔹 Base Path: ${basePath}`);

    if (headers && Object.keys(headers).length > 0) {
      console.log('\n📋 Headers:');
      Object.entries(headers).forEach(([key, value]) => {
        console.log(`   ${key}: ${value}`);
      });
    }

    if (query) {
      console.log('\n🔍 Query Parameters:');
      console.log(JSON.stringify(query, null, 2));
    }

    if (body) {
      console.log('\n📦 Request Body:');
      console.log(JSON.stringify(body, null, 2));
    }

    console.log('='.repeat(80) + '\n');

    return originalEnd(callback);
  }) as typeof req.end;

  return req;
};

export {
  attachRequestLogger,
  ENDPOINT_MAP,
  getAgent,
  getEndpointConfig,
  normalizePath,
  resolveEndpoint,
};

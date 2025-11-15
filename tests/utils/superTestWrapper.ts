import type { Application } from 'express';
import type { Test } from 'supertest';
import supertest from 'supertest';

type HttpMethod =
  | 'GET'
  | 'POST'
  | 'PUT'
  | 'DELETE'
  | 'PATCH'
  | 'HEAD'
  | 'OPTIONS';

interface EndpointConfig {
  path: string;
  method: HttpMethod;
}

interface RequestOptions {
  basePath?: string;
  headers?: Record<string, string>;
}

interface ResolvedEndpoint {
  path: string;
  method: HttpMethod | null;
}

const DEFAULT_BASE_PATH = '/api/v1';

const DEFAULT_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json',
  Accept: 'application/json',
};

const ENDPOINT_MAP = {
  // Account
  'account.forgotPassword': {
    path: '/account/forgot-password',
    method: 'POST',
  },
  'account.resetPassword': { path: '/account/reset-password', method: 'POST' },

  // Admin
  'admin.listUsers': { path: '/admin/users', method: 'GET' },

  // Auth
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

  // Billing
  'billing.createCheckoutSession': {
    path: '/billing/create-checkout-session',
    method: 'POST',
  },
  'billing.proFeature': { path: '/billing/pro-feature', method: 'GET' },

  // Two-Factor Authentication
  'tfa.setup': { path: '/tfa/setup', method: 'POST' },
  'tfa.enable': { path: '/tfa/enable', method: 'POST' },

  // Users
  'users.me': { path: '/users/me', method: 'GET' },
  'users.updateMe': { path: '/users/me', method: 'PATCH' },
  'users.avatarUploadUrl': {
    path: '/users/me/avatar-upload-url',
    method: 'POST',
  },
  'users.avatarConfirm': { path: '/users/me/avatar', method: 'POST' },
  'users.changePassword': { path: '/users/me/password', method: 'PATCH' },
  'users.changeEmail': { path: '/users/me/email', method: 'POST' },
} as const;

type EndpointKey = keyof typeof ENDPOINT_MAP;

type EndpointWithParam = 'users.get';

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

  const key = param ? `${shorthand}:${param}` : shorthand;

  const keyConfig = getEndpointConfig(key);
  if (keyConfig) {
    return keyConfig;
  }

  const shorthandConfig = getEndpointConfig(shorthand);
  if (shorthandConfig) {
    return shorthandConfig;
  }

  return { path: `/${shorthand.replaceAll('.', '/')}`, method: null };
};

type EndpointOrPath = EndpointKey | `/${string}`;

interface RequestMethod {
  (endpoint: EndpointWithParam, param: string): Test;
  (endpoint: EndpointOrPath, param?: never): Test;
}

const createRequest = (
  app: Application | null = null,
  options: RequestOptions = {}
) => {
  const basePath = options.basePath ?? DEFAULT_BASE_PATH;
  const headers = { ...DEFAULT_HEADERS, ...(options.headers ?? {}) };

  const agent = app ? supertest(app) : supertest.agent('http://localhost');

  const buildMethod = (method: Lowercase<HttpMethod>): RequestMethod => {
    return ((endpoint: string, param: string | null = null): Test => {
      const resolved = resolveEndpoint(endpoint, param);
      const fullPath = resolved.path.startsWith('/api/')
        ? resolved.path
        : normalizePath(basePath, resolved.path);

      let req: Test;
      const methodName = method as string;

      switch (methodName) {
        case 'get':
          req = agent.get(fullPath);
          break;
        case 'post':
          req = agent.post(fullPath);
          break;
        case 'put':
          req = agent.put(fullPath);
          break;
        case 'patch':
          req = agent.patch(fullPath);
          break;
        case 'delete':
          req = agent.delete(fullPath);
          break;
        case 'head':
          req = agent.head(fullPath);
          break;
        case 'options':
          req = agent.options(fullPath);
          break;
        default:
          throw new Error(`Invalid HTTP method: ${methodName}`);
      }

      Object.entries(headers).forEach(([key, value]) => {
        req.set(key, value);
      });

      const originalSet = req.set.bind(req);
      req.set = ((field: string, value?: string | string[]): Test => {
        if (field === 'user.csrfToken' && typeof value === 'string') {
          return originalSet('X-CSRF-Token', value);
        }
        if (value === undefined) {
          return req;
        }
        if (Array.isArray(value)) {
          return originalSet(field, value.join(', '));
        }
        return originalSet(field, value);
      }) as typeof req.set;

      return req;
    }) as RequestMethod;
  };

  return {
    get: buildMethod('get'),
    post: buildMethod('post'),
    put: buildMethod('put'),
    patch: buildMethod('patch'),
    delete: buildMethod('delete'),
    head: buildMethod('head'),
    options: buildMethod('options'),
  };
};

const request = (
  app: Application | null = null,
  options: RequestOptions = {}
) => createRequest(app, options);

export default request;
export type { EndpointKey, EndpointWithParam, RequestOptions };

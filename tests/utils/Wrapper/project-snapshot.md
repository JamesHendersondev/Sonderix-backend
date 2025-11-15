# Project Snapshot: C:\Dev\Projects\Sonderix-backend\tests\utils\Wrapper
Generated on: 11/15/2025 09:53:57
Git ignore rules: Not applied
---

---

## File: request.ts

```typescript
/* eslint-disable security/detect-object-injection */
import type { Application } from 'express';
import type { Test } from 'supertest';
import type supertest from 'supertest';

import type {
  EndpointKey,
  HttpMethod,
  RequestMethod,
  RequestOptions,
} from './request.type';
import {
  attachRequestLogger,
  getAgent,
  normalizePath,
  resolveEndpoint,
} from './request.utils';

const DEFAULT_BASE_PATH = '/api/v1';
const LOG_REQUESTS = false;

const DEFAULT_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json',
  Accept: 'application/json',
};

const enhanceRequest = (
  req: Test,
  headers: Record<string, string>,
  enableLogging: boolean,
  logOptions: {
    method: string;
    endpoint: string;
    fullPath: string;
    basePath: string;
    param?: string | null;
  }
): Test => {
  const originalSet = req.set.bind(req);
  const originalSend = req.send.bind(req);
  const originalQuery = req.query.bind(req);

  let requestBody: unknown = undefined;
  let requestQuery: unknown = undefined;
  const requestHeaders: Record<string, string> = { ...headers };

  req.set = ((
    field: string | Record<string, string | string[]>,
    value?: string | string[]
  ): Test => {
    if (typeof field === 'object') {
      Object.entries(field).forEach(([key, val]) => {
        if (Array.isArray(val)) {
          requestHeaders[key] = val.join(', ');
        } else {
          requestHeaders[key] = val;
        }
      });
      return originalSet(field);
    }

    if (field === 'user.csrfToken' && typeof value === 'string') {
      requestHeaders['X-CSRF-Token'] = value;
      return originalSet('X-CSRF-Token', value);
    }

    if (value === undefined) {
      return req;
    }

    if (Array.isArray(value)) {
      const joinedValue = value.join(', ');
      requestHeaders[field] = joinedValue;
      return originalSet(field, joinedValue);
    }

    requestHeaders[field] = value;
    return originalSet(field, value);
  }) as typeof req.set;

  req.send = ((data: string | object | undefined): Test => {
    requestBody = data;
    return originalSend(data);
  }) as typeof req.send;

  req.query = ((data: string | Record<string, unknown>): Test => {
    requestQuery = data;
    return originalQuery(data);
  }) as typeof req.query;

  if (enableLogging) {
    attachRequestLogger({
      req,
      method: logOptions.method,
      endpoint: logOptions.endpoint,
      fullPath: logOptions.fullPath,
      basePath: logOptions.basePath,
      headers: requestHeaders,
      query: requestQuery,
      body: requestBody,
      param: logOptions.param,
    });
  }

  return req;
};

const makeRequest = (
  agent: ReturnType<typeof supertest>,
  method: Lowercase<HttpMethod>,
  fullPath: string,
  headers: Record<string, string>,
  enableLogging: boolean,
  logOptions: {
    method: string;
    endpoint: string;
    fullPath: string;
    basePath: string;
    param?: string | null;
  }
): Test => {
  let req: Test;

  switch (method) {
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
      throw new Error(`Invalid HTTP method: ${method as string}`);
  }

  Object.entries(headers).forEach(([key, value]) => {
    req.set(key, value);
  });

  return enhanceRequest(req, headers, enableLogging, logOptions);
};

interface ShorthandRequest {
  (endpoint: EndpointKey): Test;
}

const createShorthandRequest = (
  app: Application | null = null,
  options: RequestOptions = {}
): ShorthandRequest => {
  const basePath = options.basePath ?? DEFAULT_BASE_PATH;
  const headers = { ...DEFAULT_HEADERS, ...(options.headers ?? {}) };
  const enableLogging = options.log ?? LOG_REQUESTS;
  const agent = getAgent(app);

  return (endpoint: EndpointKey): Test => {
    const resolved = resolveEndpoint(endpoint, null);

    if (!resolved.method) {
      throw new Error(`Endpoint "${endpoint}" not found in ENDPOINT_MAP`);
    }

    const fullPath = resolved.path.startsWith('/api/')
      ? resolved.path
      : normalizePath(basePath, resolved.path);

    return makeRequest(
      agent,
      resolved.method.toLowerCase() as Lowercase<HttpMethod>,
      fullPath,
      headers,
      enableLogging,
      {
        method: resolved.method,
        endpoint,
        fullPath,
        basePath,
      }
    );
  };
};

const createRequest = (
  app: Application | null = null,
  options: RequestOptions = {}
) => {
  const basePath = options.basePath ?? DEFAULT_BASE_PATH;
  const headers = { ...DEFAULT_HEADERS, ...(options.headers ?? {}) };
  const enableLogging = options.log ?? LOG_REQUESTS;
  const agent = getAgent(app);

  const buildMethod = (method: Lowercase<HttpMethod>): RequestMethod => {
    return (endpoint: string, param: string | null = null): Test => {
      const resolved = resolveEndpoint(endpoint, param);
      const fullPath = resolved.path.startsWith('/api/')
        ? resolved.path
        : normalizePath(basePath, resolved.path);

      return makeRequest(agent, method, fullPath, headers, enableLogging, {
        method: method.toUpperCase(),
        endpoint,
        fullPath,
        basePath,
        param,
      });
    };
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

function request(endpoint: EndpointKey): Test;

function request(
  app?: Application | null,
  options?: RequestOptions
): ReturnType<typeof createRequest>;

function request(
  appOrEndpoint?: Application | EndpointKey | null,
  options: RequestOptions = {}
): Test | ReturnType<typeof createRequest> {
  if (typeof appOrEndpoint === 'string') {
    return createShorthandRequest(null, options)(appOrEndpoint);
  }
  return createRequest(appOrEndpoint ?? null, options);
}

export default request;
```

---

## File: request.type.ts

```typescript
import type { Test } from 'supertest';

import type { ENDPOINT_MAP } from './request.utils';

declare module 'supertest' {
  interface Test {
    set(
      field:
        | 'Authorization'
        | 'X-CSRF-Token'
        | 'Cookie'
        | 'Accept'
        | 'Content-Type',
      value: string
    ): this;
    set(field: string, value: string | string[]): this;
    set(field: Record<string, string | string[]>): this;
  }
}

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
  log?: boolean;
}

interface ResolvedEndpoint {
  path: string;
  method: HttpMethod | null;
}

type EndpointKey = keyof typeof ENDPOINT_MAP;

type EndpointWithParam = 'auth.deleteSession';

type EndpointOrPath = EndpointKey | `/${string}`;

interface RequestMethod {
  (endpoint: EndpointWithParam, param: string): Test;
  (endpoint: EndpointOrPath, param?: never): Test;
}

export type {
  EndpointConfig,
  EndpointKey,
  EndpointWithParam,
  HttpMethod,
  RequestMethod,
  RequestOptions,
  ResolvedEndpoint,
};
```

---

## File: request.utils.ts

```typescript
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
```


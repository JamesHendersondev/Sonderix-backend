/* eslint-disable security/detect-object-injection */
import type { Application } from 'express';
import type { Test } from 'supertest';
import type supertest from 'supertest';

import { env } from '@/config/env';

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

const DEFAULT_BASE_PATH = env.TEST_DEFAULT_BASE_PATH;
const LOG_REQUESTS = false;

const DEFAULT_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json',
  Accept: 'application/json',
};

/**
 * Request Wrapper for Testing
 *
 * Features:
 * 1. Endpoint shortcuts: request('auth.login') - Uses predefined ENDPOINT_MAP
 * 2. Parametrized routes: request('auth.deleteSession', sessionId) - Auto-replaces :params
 * 3. Direct paths: request().delete('/custom/path') - Bypass ENDPOINT_MAP
 * 4. Base URL support: request().delete('base', '/sessions/123') - Prepends base path
 * 5. Request logging: Detailed request/response logging (configurable)
 *
 * Usage:
 * - Shorthand: request('auth.login').send({ email, password })
 * - With param: request('auth.deleteSession', sessionId).set('Authorization', token)
 * - Direct: request().post('/custom/endpoint').send(data)
 * - With base: request().delete('base', '/sessions/123').set('Cookie', cookie)
 */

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

    if (field.toLowerCase() === 'authorization' && typeof value === 'string') {
      const trimmedValue = value.trim();
      if (!trimmedValue.toLowerCase().startsWith('bearer ')) {
        const bearerValue = `Bearer ${trimmedValue}`;
        requestHeaders[field] = bearerValue;
        return originalSet(field, bearerValue);
      }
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
  (endpoint: EndpointKey, param?: string): Test;
}

const createShorthandRequest = (
  app: Application | null = null,
  options: RequestOptions = {}
): ShorthandRequest => {
  const basePath = options.basePath ?? DEFAULT_BASE_PATH;
  const headers = { ...DEFAULT_HEADERS, ...(options.headers ?? {}) };
  const enableLogging = options.log ?? LOG_REQUESTS;
  const agent = getAgent(app);

  return (endpoint: EndpointKey, param?: string): Test => {
    const resolved = resolveEndpoint(endpoint, param ?? null);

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
        param: param ?? null,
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
    return (pathOrBase: string, pathOrParam?: string | null): Test => {
      let fullPath: string;
      let endpoint: string;
      let param: string | null = null;

      if (pathOrBase.startsWith('/')) {
        fullPath = pathOrBase;
        endpoint = pathOrBase;
      } else if (pathOrBase === 'base' && pathOrParam?.startsWith('/')) {
        fullPath = normalizePath(basePath, pathOrParam);
        endpoint = pathOrParam;
      } else {
        param = pathOrParam ?? null;
        const resolved = resolveEndpoint(pathOrBase, param);

        if (!resolved.method) {
          fullPath = pathOrBase.startsWith('/api/')
            ? pathOrBase
            : normalizePath(basePath, pathOrBase);
          endpoint = pathOrBase;
        } else {
          fullPath = resolved.path.startsWith('/api/')
            ? resolved.path
            : normalizePath(basePath, resolved.path);
          endpoint = pathOrBase;
        }
      }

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

function request(endpoint: EndpointKey, param?: string): Test;

function request(
  app?: Application | null,
  options?: RequestOptions
): ReturnType<typeof createRequest>;

function request(
  appOrEndpoint?: Application | EndpointKey | null,
  paramOrOptions?: string | RequestOptions
): Test | ReturnType<typeof createRequest> {
  if (typeof appOrEndpoint === 'string') {
    const param =
      typeof paramOrOptions === 'string' ? paramOrOptions : undefined;
    return createShorthandRequest(null, {})(appOrEndpoint, param);
  }

  const options = typeof paramOrOptions === 'object' ? paramOrOptions : {};
  return createRequest(appOrEndpoint ?? null, options);
}

export default request;

/* eslint-disable security/detect-object-injection */
import type { Application } from 'express';
import type { Test } from 'supertest';
import supertest from 'supertest';

import app from '@/app';

import type {
  EndpointKey,
  HttpMethod,
  RequestMethod,
  RequestOptions,
} from './request.type';
import {
  attachRequestLogger,
  normalizePath,
  resolveEndpoint,
} from './request.utils';

const defaultApp: Application | null = app;
const DEFAULT_BASE_PATH = '/api/v1';
const LOG_REQUESTS = false;

const DEFAULT_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json',
  Accept: 'application/json',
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

  const targetApp = app || defaultApp;

  if (!targetApp) {
    throw new Error(
      'Application instance is required. Please pass your Express app to request(app)'
    );
  }

  const agent = supertest(targetApp);

  return ((endpoint: EndpointKey): Test => {
    const resolved = resolveEndpoint(endpoint, null);

    if (!resolved.method) {
      throw new Error(`Endpoint "${endpoint}" not found in ENDPOINT_MAP`);
    }

    const fullPath = resolved.path.startsWith('/api/')
      ? resolved.path
      : normalizePath(basePath, resolved.path);

    let req: Test;
    const methodName = resolved.method.toLowerCase() as Lowercase<HttpMethod>;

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
        throw new Error(`Invalid HTTP method: ${String(methodName)}`);
    }

    Object.entries(headers).forEach(([key, value]) => {
      req.set(key, value);
    });

    const originalSet = req.set.bind(req);
    const originalSend = req.send.bind(req);
    const originalQuery = req.query.bind(req);

    let requestBody: unknown = undefined;
    let requestQuery: unknown = undefined;
    const requestHeaders: Record<string, string> = { ...headers };

    req.set = ((field: string, value?: string | string[]): Test => {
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
        method: resolved.method,
        endpoint,
        fullPath,
        basePath,
        headers: requestHeaders,
        query: requestQuery,
        body: requestBody,
      });
    }

    return req;
  }) as ShorthandRequest;
};

const createRequest = (
  app: Application | null = null,
  options: RequestOptions = {}
) => {
  const basePath = options.basePath ?? DEFAULT_BASE_PATH;
  const headers = { ...DEFAULT_HEADERS, ...(options.headers ?? {}) };
  const enableLogging = options.log ?? LOG_REQUESTS;

  const targetApp = app || defaultApp;

  if (!targetApp) {
    throw new Error(
      'Application instance is required. Please pass your Express app to request(app)'
    );
  }

  const agent = supertest(targetApp);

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
      const originalSend = req.send.bind(req);
      const originalQuery = req.query.bind(req);

      let requestBody: unknown = undefined;
      let requestQuery: unknown = undefined;
      const requestHeaders: Record<string, string> = { ...headers };

      req.set = ((field: string, value?: string | string[]): Test => {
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
          method: method.toUpperCase(),
          endpoint,
          fullPath,
          basePath,
          headers: requestHeaders,
          query: requestQuery,
          body: requestBody,
          param,
        });
      }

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

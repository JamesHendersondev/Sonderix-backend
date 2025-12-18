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

const normalizeHeaderValue = (value: string | string[]): string => {
  return Array.isArray(value) ? value.join(', ') : value;
};

const processAuthHeader = (value: string): string => {
  const trimmed = value.trim();
  return trimmed.toLowerCase().startsWith('bearer ')
    ? trimmed
    : `Bearer ${trimmed}`;
};

const createHeaderInterceptor = (
  originalSet: Test['set'],
  headers: Record<string, string>
) => {
  return ((
    field: string | Record<string, string | string[]>,
    value?: string | string[]
  ): Test => {
    if (typeof field === 'object') {
      Object.entries(field).forEach(([key, val]) => {
        headers[key] = normalizeHeaderValue(val);
      });
      return originalSet(field);
    }

    if (field === 'user.csrfToken' && typeof value === 'string') {
      headers['X-CSRF-Token'] = value;
      return originalSet('X-CSRF-Token', value);
    }

    if (value === undefined) {
      return originalSet(field, '') as Test;
    }

    const processedValue =
      field.toLowerCase() === 'authorization' && typeof value === 'string'
        ? processAuthHeader(value)
        : normalizeHeaderValue(value);

    headers[field] = processedValue;
    return originalSet(field, processedValue);
  }) as typeof originalSet;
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

  let requestBody: unknown;
  let requestQuery: unknown;

  req.set = createHeaderInterceptor(originalSet, headers);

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
      headers,
      query: requestQuery,
      body: requestBody,
      param: logOptions.param,
    });
  }

  return req;
};

const HTTP_METHODS = [
  'get',
  'post',
  'put',
  'patch',
  'delete',
  'head',
  'options',
] as const;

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
  if (!HTTP_METHODS.includes(method)) {
    throw new Error(`Invalid HTTP method: ${method}`);
  }

  const req = agent[method](fullPath);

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
  const headers = { ...DEFAULT_HEADERS, ...options.headers };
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

const buildRequestPath = (
  pathOrBase: string,
  pathOrParam: string | null | undefined,
  basePath: string
): { fullPath: string; endpoint: string; param: string | null } => {
  if (pathOrBase.startsWith('/')) {
    return { fullPath: pathOrBase, endpoint: pathOrBase, param: null };
  }

  if (pathOrBase === 'base' && pathOrParam?.startsWith('/')) {
    return {
      fullPath: normalizePath(basePath, pathOrParam),
      endpoint: pathOrParam,
      param: null,
    };
  }

  const param = pathOrParam ?? null;
  const resolved = resolveEndpoint(pathOrBase, param);

  if (!resolved.method) {
    const fullPath = pathOrBase.startsWith('/api/')
      ? pathOrBase
      : normalizePath(basePath, pathOrBase);
    return { fullPath, endpoint: pathOrBase, param };
  }

  const fullPath = resolved.path.startsWith('/api/')
    ? resolved.path
    : normalizePath(basePath, resolved.path);

  return { fullPath, endpoint: pathOrBase, param };
};

const createRequest = (
  app: Application | null = null,
  options: RequestOptions = {}
) => {
  const basePath = options.basePath ?? DEFAULT_BASE_PATH;
  const headers = { ...DEFAULT_HEADERS, ...options.headers };
  const enableLogging = options.log ?? LOG_REQUESTS;
  const agent = getAgent(app);

  const buildMethod = (method: Lowercase<HttpMethod>): RequestMethod => {
    return (pathOrBase: string, pathOrParam?: string | null): Test => {
      const { fullPath, endpoint, param } = buildRequestPath(
        pathOrBase,
        pathOrParam,
        basePath
      );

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

import type { Test } from 'supertest';

import type { ENDPOINT_MAP } from './request.utils';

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

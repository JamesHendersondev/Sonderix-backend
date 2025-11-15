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

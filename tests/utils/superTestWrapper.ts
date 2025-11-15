import type { Application } from 'express';
import type { Test } from 'supertest';
import supertest from 'supertest';

import app from '@/app';

type HttpMethod =
  | 'get'
  | 'post'
  | 'put'
  | 'patch'
  | 'delete'
  | 'head'
  | 'options';

interface RequestWrapper {
  get: (path: string) => Test;
  post: (path: string) => Test;
  put: (path: string) => Test;
  patch: (path: string) => Test;
  delete: (path: string) => Test;
  head: (path: string) => Test;
  options: (path: string) => Test;
}

let defaultApp: Application | null = app;
let defaultBaseUrl = '/api/v1';

export const setDefaultApp = (app: Application): void => {
  defaultApp = app;
};

export const setDefaultBaseUrl = (baseUrl: string): void => {
  defaultBaseUrl = baseUrl;
};

const request = (app?: Application, baseUrl?: string): RequestWrapper => {
  const targetApp = app || defaultApp;
  const targetBaseUrl = baseUrl || defaultBaseUrl;

  if (!targetApp) {
    throw new Error(
      'No app provided. Either pass an app or set a default app using setDefaultApp()'
    );
  }

  const agent = supertest(targetApp);

  const normalizeUrl = (path: string): string => {
    const base = targetBaseUrl.endsWith('/')
      ? targetBaseUrl.slice(0, -1)
      : targetBaseUrl;
    const sub = path.startsWith('/') ? path : `/${path}`;
    return `${base}${sub}`;
  };

  const createMethodWrapper = (method: HttpMethod) => {
    return (path: string): Test => {
      const fullUrl = normalizeUrl(path);
      if (method === 'get') return agent.get(fullUrl);
      if (method === 'post') return agent.post(fullUrl);
      if (method === 'put') return agent.put(fullUrl);
      if (method === 'patch') return agent.patch(fullUrl);
      if (method === 'delete') return agent.delete(fullUrl);
      if (method === 'head') return agent.head(fullUrl);
      return agent.options(fullUrl);
    };
  };

  return {
    get: createMethodWrapper('get'),
    post: createMethodWrapper('post'),
    put: createMethodWrapper('put'),
    patch: createMethodWrapper('patch'),
    delete: createMethodWrapper('delete'),
    head: createMethodWrapper('head'),
    options: createMethodWrapper('options'),
  };
};

export default request;

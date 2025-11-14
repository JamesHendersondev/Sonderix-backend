import type { NextFunction, Request, RequestHandler, Response } from 'express';

export type TypedRequestHandler<T> = (
  req: Request<
    T extends { params: object } ? T['params'] : Record<string, unknown>,
    unknown,
    T extends { body: object } ? T['body'] : unknown,
    T extends { query: object } ? T['query'] : Record<string, unknown>
  >,
  res: Response,
  next: NextFunction
) => ReturnType<RequestHandler>;

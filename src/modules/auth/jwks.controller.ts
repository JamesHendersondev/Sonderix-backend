import { createPublicKey } from 'node:crypto';

import type { Request, Response } from 'express';
import { injectable } from 'tsyringe';

import { env } from '@/config/env';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
import { BaseController } from '@/shared/utils/base-controller';

@injectable()
class JwksController extends BaseController {
  public constructor() {
    super();
  }
  public getJwks = (_req: Request, res: Response) => {
    try {
      const publicKeyPem = Buffer.from(
        env.JWT_PUBLIC_KEY_PEM_BASE64,
        'base64'
      ).toString('utf-8');

      const publicKey = createPublicKey(publicKeyPem);

      const jwk = publicKey.export({ format: 'jwk' });

      const jwks = {
        keys: [
          {
            ...jwk,
            kid: env.JWT_KID,
            use: 'sig',
            alg: env.JWT_ALG,
          },
        ],
      };

      res.json(jwks);
    } catch (err: unknown) {
      if (err instanceof AppError) {
        throw err;
      }
      const original = err instanceof Error ? err : new Error(String(err));
      throw new AppError({
        message: ErrorCodes.GENERAL.INTERNAL_SERVER_ERROR.message,
        statusCode: ErrorCodes.GENERAL.INTERNAL_SERVER_ERROR.statusCode,
        isOperational: false,
        originalError: original,
        isUnExpectedError: true,
        operation: 'WRITE YOUR OPERATION',
        code: ErrorCodes.GENERAL.INTERNAL_SERVER_ERROR.code,
      });
    }
  };
}

export { JwksController };

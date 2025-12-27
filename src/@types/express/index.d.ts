import type { Role } from '@prisma/client';

export type DecodedUserPayload = {
  type?: string;
  userId: string;
  sessionID: string;
  role: Role;
};

declare global {
  namespace Express {
    interface Request {
      user: DecodedUserPayload;
    }
  }
}

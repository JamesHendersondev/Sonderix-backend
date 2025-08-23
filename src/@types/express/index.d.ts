import { Role } from '@prisma/client';

export type DecodedUserPayload = {
  userId: string;
  role: Role;
};

declare global {
  namespace Express {
    interface Request {
      user: DecodedUserPayload;
    }
  }
}

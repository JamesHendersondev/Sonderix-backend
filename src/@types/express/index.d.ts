import type { Role } from '@prisma/client';
import type { Profile } from 'passport-google-oauth20';

export type DecodedUserPayload = {
  type?: string;
  userId: string;
  sessionID: string;
  role: Role;
};

declare global {
  namespace Express {
    interface Request {
      user: DecodedUserPayload | Profile;
    }
  }
}

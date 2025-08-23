export type DecodedUserPayload = {
  userId: string;
  role: string;
};

declare global {
  namespace Express {
    interface Request {
      user?: DecodedUserPayload;
    }
  }
}

export {};

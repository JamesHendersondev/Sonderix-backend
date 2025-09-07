export type EmailOrID =
  | {
      userID: string;
      email?: string;
    }
  | {
      userID?: string;
      email: string;
    };

export type CreateTotpAuth = {
  userID: string;
  encryptedTotpSecret: string;
  hashedRecoveryCodes: string[];
};

export type authRecord = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  active: boolean;
  userId: string;
  hashedRecoveryCodes: string[];
  hashedEmailCode: string | null;
  encryptedTotpSecret: string | null;
};

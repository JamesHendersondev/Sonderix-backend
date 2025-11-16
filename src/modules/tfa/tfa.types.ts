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

// Response Type

export interface InitiateResponseData {
  qrCodeURL: string;
  manualEntryCode: string;
}

export interface SetupCompleteResponseData {
  qrCodeURL: string;
  recoveryCodes: string[];
}

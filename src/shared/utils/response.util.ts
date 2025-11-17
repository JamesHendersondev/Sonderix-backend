import type { Response } from 'express';

import { env } from '@/config/env';
import type {
  AvatarUploadConfirmedResponseDataType,
  AvatarUploadUrlResponseDataType,
  CheckoutUrlResponseDataType,
  CsrfGenerateResponseDataType,
  HealthResponseDataType,
  InitiateResponseDataType,
  ListSessionsResponseDataType,
  ListUsersResponseDataType,
  LoginResponseDataType,
  LoginTfaResponseDataType,
  ProfileFetchedResponseDataType,
  ProfileUpdateResponseDataType,
  RegisterResponseDataType,
  SessionRefreshedResponseDataType,
  SetupCompleteResponseDataType,
  TfaVerifiedResponseDataType,
} from '@/modules/types/response.type';
import type {
  ApiResponse,
  SuccessPath,
} from '@/shared/constants/success-codes';
import successCodes from '@/shared/constants/success-codes';

interface SetRefreshTokenOptions {
  token: string;
  expires: Date;
}

interface ResponseOptions {
  setRefreshToken?: SetRefreshTokenOptions;
  delRefreshToken?: boolean;
}

// Auth
type RegisterRequiredData = 'S-AUTH.REGISTER';
type LoginRequiredData = 'S-AUTH.LOGIN_SUCCESS';
type LoginTfaRequiredData = 'S-AUTH.LOGIN_TFA_REQUIRED';
type TfaVerifiedRequiredData = 'S-AUTH.TFA_VERIFIED';
type SessionRefreshRequiredData = 'S-AUTH.SESSION_REFRESHED';
type CsrfGeneratedRequiredData = 'S-AUTH.CSRF_TOKEN_GENERATED';
type ListSessionsRequiredData = 'S-AUTH.SESSIONS_LISTED';

// Admin
type ListUsersRequiredData = 'S-ADMIN.USERS_LISTED';

// Billing
type CheckoutUrlRequiredData = 'S-BILLING.CHECKOUT_SESSION_CREATED';

// Heath
type GetHeathRequiredData = 'S-HEALTH.CHECK_SUCCESS';

// Tfa
type InitiateRequiredData = 'S-TFA.SETUP_INITIATED';
type CompleteRequiredData = 'S-TFA.SETUP_COMPLETED';

// User
type ProfileFetchRequiredData = 'S-USERS.PROFILE_FETCHED';
type ProfileUpdateRequiredData = 'S-USERS.PROFILE_UPDATED';
type AvatarUpdateUrlRequiredData = 'S-USERS.AVATAR_UPLOAD_URL_GENERATED';
type AvatarUploadConfirmRequiredData = 'S-USERS.AVATAR_UPLOAD_CONFIRMED';

type requiredParams<T extends SuccessPath> =
  // AUTH
  T extends RegisterRequiredData
    ? [route: T, data: RegisterResponseDataType, options?: ResponseOptions]
    : T extends LoginRequiredData
      ? [route: T, data: LoginResponseDataType, options?: ResponseOptions]
      : T extends LoginTfaRequiredData
        ? [route: T, data: LoginTfaResponseDataType, options?: ResponseOptions]
        : T extends TfaVerifiedRequiredData
          ? [
              route: T,
              data: TfaVerifiedResponseDataType,
              options?: ResponseOptions,
            ]
          : T extends SessionRefreshRequiredData
            ? [
                route: T,
                data: SessionRefreshedResponseDataType,
                options?: ResponseOptions,
              ]
            : T extends CsrfGeneratedRequiredData
              ? [
                  route: T,
                  data: CsrfGenerateResponseDataType,
                  options?: ResponseOptions,
                ]
              : T extends ListSessionsRequiredData
                ? [
                    route: T,
                    data: ListSessionsResponseDataType,
                    options?: ResponseOptions,
                  ]
                : // ADMIN
                  T extends ListUsersRequiredData
                  ? [
                      route: T,
                      data: ListUsersResponseDataType,
                      options?: ResponseOptions,
                    ]
                  : // Billing
                    T extends CheckoutUrlRequiredData
                    ? [
                        route: T,
                        data: CheckoutUrlResponseDataType,
                        options?: ResponseOptions,
                      ]
                    : // Health
                      T extends GetHeathRequiredData
                      ? [
                          route: T,
                          data: HealthResponseDataType,
                          options?: ResponseOptions,
                        ]
                      : // TFA
                        T extends InitiateRequiredData
                        ? [
                            route: T,
                            data: InitiateResponseDataType,
                            options?: ResponseOptions,
                          ]
                        : T extends CompleteRequiredData
                          ? [
                              route: T,
                              data: SetupCompleteResponseDataType,
                              options?: ResponseOptions,
                            ]
                          : // Users
                            T extends ProfileFetchRequiredData
                            ? [
                                route: T,
                                data: ProfileFetchedResponseDataType,
                                options?: ResponseOptions,
                              ]
                            : T extends ProfileUpdateRequiredData
                              ? [
                                  route: T,
                                  data: ProfileUpdateResponseDataType,
                                  options?: ResponseOptions,
                                ]
                              : T extends AvatarUpdateUrlRequiredData
                                ? [
                                    route: T,
                                    data: AvatarUploadUrlResponseDataType,
                                    options?: ResponseOptions,
                                  ]
                                : T extends AvatarUploadConfirmRequiredData
                                  ? [
                                      route: T,
                                      data: AvatarUploadConfirmedResponseDataType,
                                      options?: ResponseOptions,
                                    ]
                                  : [
                                      route: T,
                                      data?: object,
                                      options?: ResponseOptions,
                                    ];

const sendResponse = <T extends SuccessPath>(
  res: Response,
  ...args: requiredParams<T>
) => {
  const [route, data, options] = args;
  const { setRefreshToken, delRefreshToken } = options || {};

  const parts = route.split('.') as [string, string];
  const [category, action] = parts;
  const categoryObj =
    successCodes[category.replace(/^S-/, '') as keyof typeof successCodes];
  const successCode = categoryObj?.[
    action as keyof typeof categoryObj
  ] as ApiResponse;

  if (setRefreshToken) {
    const expiresDate = new Date(setRefreshToken.expires);
    const maxAge = Math.max(0, expiresDate.getTime() - Date.now());

    if (!isNaN(expiresDate.getTime()) && maxAge > 0) {
      res.cookie(env.COOKIE_REFRESH_NAME, setRefreshToken.token, {
        httpOnly: true,
        secure: env.COOKIE_SECURE,
        sameSite: env.COOKIE_SAMESITE,
        path: env.COOKIE_REFRESH_PATH,
        maxAge,
      });
    }
  }

  if (delRefreshToken) {
    res.clearCookie(env.COOKIE_REFRESH_NAME, {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: env.COOKIE_SAMESITE,
      path: env.COOKIE_REFRESH_PATH,
    });
  }

  const response: { code: string; message: string; data?: object } = {
    code: successCode.code,
    message: successCode.message,
  };

  if (data) {
    response.data = data;
  }

  return res.status(successCode.statusCode).json(response);
};

export default sendResponse;

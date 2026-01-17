import { faker } from '@faker-js/faker';
import { randomUUID } from 'crypto';
import { subMinutes } from 'date-fns';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import createTestAccount, { genPassword } from 'tests/helpers/auth.helper';
import getToken from 'tests/utils/emailQueue.utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import app from '@/app';

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;
import { findUserSession } from '@tests/utils/database.utils';
import validateResponse from '@tests/utils/responseValidate';

import { env } from '@/config/env';
import type { SanitizedUserType } from '@/modules/types/response.type';

vi.mock('@/shared/utils/storage/providers/cloudinary', () => ({
  generateSignedUploadParams: vi.fn(),
  verifyUploadResponse: vi.fn(),
  getAssetDetails: vi.fn(),
  deleteAsset: vi.fn(),
}));

const cloudinaryModule =
  await import('@/shared/utils/storage/providers/cloudinary');

const mockGenerateSignedUploadParams = vi.mocked(
  cloudinaryModule.generateSignedUploadParams
);

const mockVerifyUploadResponse = vi.mocked(
  cloudinaryModule.verifyUploadResponse
);

const mockGetAssetDetails = vi.mocked(cloudinaryModule.getAssetDetails);

const mockDeleteAsset = vi.mocked(cloudinaryModule.deleteAsset);

beforeEach(() => {
  vi.clearAllMocks();

  mockGenerateSignedUploadParams.mockReturnValue({
    signature: 'mock-signature',
    timestamp: 1_760_000_000,
    apiKey: 'mock-api-key',
    publicId: 'user_avatars/mock-public-id',
    folder: 'user_avatars',
    allowedFormats: ['png', 'jpg', 'jpeg'],
  });

  mockVerifyUploadResponse.mockReturnValue(true);

  mockGetAssetDetails.mockResolvedValue({
    publicId: 'user_avatars/mock-public-id',
    assetId: 'mock-asset-id',
    bytes: 1 * 1024 * 1024,
    format: 'png',
    secureUrl:
      'https://res.cloudinary.com/mock/image/upload/v12345/user_avatars/mock-public-id.png',
    version: 12345,
  });

  mockDeleteAsset.mockResolvedValue(undefined);
});

describe('User Data Retrieval | GET /users/me', () => {
  it('should successfully fetch the authenticated user profile', async () => {
    const userData = await createTestAccount();

    const res = await request(app)
      .get(`${BASE_URL}/users/me`)
      .set('Authorization', `Bearer ${userData.accessToken}`);

    const userFetchedData: SanitizedUserType = res.body.data
      .user as SanitizedUserType;

    validateResponse(res, 'S-USERS.PROFILE_FETCHED');

    if (
      !userFetchedData.role ||
      !userFetchedData.name ||
      !userFetchedData.email
    ) {
      throw Error('Missing or invalid fields in userData object');
    }
  });

  it('should Send Error | Auth Header Missing', async () => {
    const res = await request(app).get(`${BASE_URL}/users/me`);

    validateResponse(res, 'E-GENERAL.UNAUTHORIZED');
  });

  it('should Send Error | Auth Token Invalid', async () => {
    const res = await request(app)
      .get(`${BASE_URL}/users/me`)
      .set(
        'Authorization',
        `Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiJjbWdkMnJyZzMwMDAwdnZjd3BkMGt2cTlpIiwicm9sZSI6Ik1FTUJFUiIsImlhdCI6MTc1OTYzMDg4NiwiZXhwIjoxNzU5NjM0NDg2fQ.YprqYWXU_SPzCjkjaxjn3ccyVlVqmkZH5GjpHHlz6IM`
      );

    validateResponse(res, 'E-AUTH.INVALID_TOKEN');
  });

  it('should Send Error | Auth Token Expired', async () => {
    const userData = await createTestAccount();
    const userSession = await findUserSession(userData.email);
    const exp = Math.floor(subMinutes(new Date(), 60).getTime() / 1000);

    const payload = {
      iss: env.AUTH_ISSUER,
      aud: env.AUTH_AUDIENCE,
      sid: userSession.id,
      role: 'MEMBER',
      jti: randomUUID(),
      iat: exp - 10,
      nbf: exp - 10,
      token_type: 'normal',
      exp,
    };
    const privateKey = Buffer.from(
      env.JWT_PRIVATE_KEY_PEM_BASE64,
      'base64'
    ).toString('utf8');

    const expiredToken = jwt.sign(payload, privateKey, {
      algorithm: env.JWT_ALG,
      keyid: env.JWT_KID,
      noTimestamp: true,
    });

    const res = await request(app)
      .get(`${BASE_URL}/users/me`)
      .set('Authorization', `Bearer ${expiredToken}`);

    validateResponse(res, 'E-AUTH.TOKEN_EXPIRED');
  });

  it("should successfully update the user's name when authenticated", async () => {
    const user = await createTestAccount();

    const res = await request(app)
      .patch(`${BASE_URL}/users/me`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({
        name: 'john',
      });

    validateResponse(res, 'S-USERS.PROFILE_UPDATED');
  });

  it('should return 401 Unauthorized if no token is provided', async () => {
    const user = await createTestAccount();

    const res = await request(app)
      .get(`${BASE_URL}/users/me`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({
        name: 'john',
      });

    validateResponse(res, 'E-GENERAL.UNAUTHORIZED');
  });

  it('should return 400 Bad Request for invalid data', async () => {
    const user = await createTestAccount();

    const res = await request(app)
      .patch(`${BASE_URL}/users/me`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({
        name: 'A',
      });

    validateResponse(res, 'E-VALIDATION.VALIDATION_ERROR', {
      message: 'Validation error: Name must be at least 2 characters',
    });
  });

  it('should handle an empty request body gracefully', async () => {
    const user = await createTestAccount();

    const res = await request(app)
      .patch(`${BASE_URL}/users/me`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({});

    validateResponse(res, 'E-VALIDATION.VALIDATION_ERROR', {
      message:
        'Validation error: At least one field must be provided for update. Available fields: name',
    });
  });
});

describe('Avatar Upload Flow', () => {
  const fakeCloudinaryResponse = {
    asset_id: 'mock-asset-id',
    public_id: 'user_avatars/mock-public-id',
    version: 12345,
    signature: 'mock-cloudinary-signature',
    secure_url:
      'https://res.cloudinary.com/mock/image/upload/v12345/user_avatars/mock-public-id.png',
    bytes: 100,
    format: 'png',
    resource_type: 'image',
    created_at: '2025-10-11T13:53:00Z',
    tags: [],
    type: 'upload',
    etag: 'etag',
    placeholder: false,
    url: 'http://res.cloudinary.com/mock/image/upload/v12345/user_avatars/mock-public-id.png',
    folder: 'user_avatars',
    access_mode: 'public',
    overwritten: false,
    original_filename: 'mock-file',
    api_key: 'mock-api-key',
  };

  it('should successfully finalize an upload when the file is valid', async () => {
    const user = await createTestAccount();

    const signedUrlRes = await request(app)
      .post(`${BASE_URL}/users/me/avatar-upload-url`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({
        contentType: 'image/png',
        fileSize: 1_449_272,
      });

    validateResponse(signedUrlRes, 'S-USERS.AVATAR_UPLOAD_URL_GENERATED');

    expect(signedUrlRes.body.data).toMatchObject({
      user: {
        signature: 'mock-signature',
        publicId: 'user_avatars/mock-public-id',
        folder: 'user_avatars',
        allowedFormats: ['png', 'jpg', 'jpeg'],
      },
    });

    const confirmRes = await request(app)
      .post(`${BASE_URL}/users/me/avatar`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send(fakeCloudinaryResponse);

    validateResponse(confirmRes, 'S-USERS.AVATAR_UPLOAD_CONFIRMED');

    expect(confirmRes.body.data.user.avatarUrl).toBe(
      'https://res.cloudinary.com/mock/image/upload/v12345/user_avatars/mock-public-id.png'
    );

    expect(mockVerifyUploadResponse).toHaveBeenCalledTimes(1);
    expect(mockVerifyUploadResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        signature: fakeCloudinaryResponse.signature,
      })
    );
    expect(mockGetAssetDetails).toHaveBeenCalledTimes(1);
    expect(mockGetAssetDetails).toHaveBeenCalledWith(
      fakeCloudinaryResponse.public_id
    );
    expect(mockDeleteAsset).not.toHaveBeenCalled();

    const meRes = await request(app)
      .get(`${BASE_URL}/users/me`)
      .set('Authorization', `Bearer ${user.accessToken}`);

    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.avatarUrl).toBe(
      'https://res.cloudinary.com/mock/image/upload/v12345/user_avatars/mock-public-id.png'
    );
  });

  it('should reject the upload and delete the asset if the file size is too large', async () => {
    mockGetAssetDetails.mockResolvedValueOnce({
      publicId: 'user_avatars/mock-public-id',
      assetId: 'mock-asset-id',
      bytes: 10 * 1024 * 1024,
      format: 'png',
      secureUrl:
        'https://res.cloudinary.com/mock/image/upload/v12345/user_avatars/mock-public-id.png',
      version: 12345,
    });

    const user = await createTestAccount();

    const signedUrlRes = await request(app)
      .post(`${BASE_URL}/users/me/avatar-upload-url`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({
        contentType: 'image/png',
        fileSize: 1_449_272,
      });

    validateResponse(signedUrlRes, 'S-USERS.AVATAR_UPLOAD_URL_GENERATED');

    const confirmRes = await request(app)
      .post(`${BASE_URL}/users/me/avatar`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send(fakeCloudinaryResponse);

    validateResponse(confirmRes, 'E-USER.AVATAR_FILE_TOO_LARGE');

    expect(mockVerifyUploadResponse).toHaveBeenCalledTimes(1);
    expect(mockGetAssetDetails).toHaveBeenCalledTimes(1);
    expect(mockDeleteAsset).toHaveBeenCalledTimes(1);
    expect(mockDeleteAsset).toHaveBeenCalledWith(
      fakeCloudinaryResponse.public_id
    );

    const meRes = await request(app)
      .get(`${BASE_URL}/users/me`)
      .set('Authorization', `Bearer ${user.accessToken}`);

    validateResponse(meRes, 'S-USERS.PROFILE_FETCHED');
  });

  it('should reject the upload if the Cloudinary signature is invalid', async () => {
    mockVerifyUploadResponse.mockReturnValueOnce(false);

    const user = await createTestAccount();

    const signedUrlRes = await request(app)
      .post(`${BASE_URL}/users/me/avatar-upload-url`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({
        contentType: 'image/png',
        fileSize: 1_449_272,
      });

    validateResponse(signedUrlRes, 'S-USERS.AVATAR_UPLOAD_URL_GENERATED');

    const confirmRes = await request(app)
      .post(`${BASE_URL}/users/me/avatar`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send(fakeCloudinaryResponse);

    validateResponse(confirmRes, 'E-USER.AVATAR_INVALID_UPLOAD_SIGNATURE');

    expect(mockVerifyUploadResponse).toHaveBeenCalledTimes(1);
    expect(mockGetAssetDetails).not.toHaveBeenCalled();
    expect(mockDeleteAsset).not.toHaveBeenCalled();
  });
});

describe('Session Testing', () => {
  it('Verify that a user can change their password, and that the new password works while the old one is invalidated.', async () => {
    const user = await createTestAccount();

    const newPassword = genPassword();

    const res = await request(app)
      .patch(`${BASE_URL}/users/me/password`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({
        currentPassword: user.password,
        newPassword: newPassword,
      });

    validateResponse(res, 'S-USERS.PASSWORD_UPDATED');

    const res_login = await request(app).post(`${BASE_URL}/auth/login`).send({
      email: user.email,
      password: user.password,
    });

    validateResponse(res_login, 'E-AUTH.INVALID_PASSWORD');

    const res_newLogin = await request(app)
      .post(`${BASE_URL}/auth/login`)
      .send({
        email: user.email,
        password: newPassword,
      });

    validateResponse(res_newLogin, 'S-AUTH.LOGIN_SUCCESS');
  });

  it('Ensure the system rejects a password change attempt if the current password is wrong.', async () => {
    const user = await createTestAccount();

    const newPassword = genPassword();

    const res = await request(app)
      .patch(`${BASE_URL}/users/me/password`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({
        currentPassword: newPassword,
        newPassword: newPassword,
      });

    validateResponse(res, 'E-AUTH.INVALID_PASSWORD');
  });

  it('Prove that changing a password revokes all other active sessions.', async () => {
    const user = await createTestAccount();

    const tokenDevice1 = user.accessToken;

    const res_login = await request(app).post(`${BASE_URL}/auth/login`).send({
      email: user.email,
      password: user.password,
    });

    validateResponse(res_login, 'S-AUTH.LOGIN_SUCCESS');

    const tokenDevice2 = res_login.body.data.accessToken as string;

    const newPassword = genPassword();

    const res = await request(app)
      .patch(`${BASE_URL}/users/me/password`)
      .set('Authorization', `Bearer ${tokenDevice1}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({
        currentPassword: user.password,
        newPassword: newPassword,
      });

    validateResponse(res, 'S-USERS.PASSWORD_UPDATED');

    const res_device_1 = await request(app)
      .get(`${BASE_URL}/users/me`)
      .set('Authorization', `Bearer ${tokenDevice1}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie);

    validateResponse(res_device_1, 'S-USERS.PROFILE_FETCHED');

    const res_device_2 = await request(app)
      .get(`${BASE_URL}/users/me`)
      .set('Authorization', `Bearer ${tokenDevice2}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie);

    validateResponse(res_device_2, 'E-AUTH.SESSION_NOT_FOUND');
  });
  it('Verify the entire two-phase email change flow from request to confirmation', async () => {
    const user = await createTestAccount();

    const new_Email = faker.internet.email();

    const res = await request(app)
      .post(`${BASE_URL}/users/me/email`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({ newEmail: new_Email, currentPassword: user.password });

    validateResponse(res, 'S-USERS.EMAIL_CHANGE_REQUESTED');

    const token = await getToken(new_Email, 'send-verification-email');

    const res_verify = await request(app)
      .get(`${BASE_URL}/auth/verify-email`)
      .query({
        token,
      });
    validateResponse(res_verify, 'S-AUTH.EMAIL_VERIFIED');

    const res_newLogin = await request(app)
      .post(`${BASE_URL}/auth/login`)
      .send({
        email: new_Email,
        password: user.password,
      });

    validateResponse(res_newLogin, 'S-AUTH.LOGIN_SUCCESS');
  });

  it('Ensure a user cannot claim an email address already registered to another user.', async () => {
    const user_A = await createTestAccount();
    const user_B = await createTestAccount();

    const res = await request(app)
      .post(`${BASE_URL}/users/me/email`)
      .set('Authorization', `Bearer ${user_A.accessToken}`)
      .set('X-CSRF-Token', user_A.csrfToken)
      .set('Cookie', user_A.csrfCookie)
      .send({ newEmail: user_B.email, currentPassword: user_A.password });

    validateResponse(res, 'E-USER.USER_ALREADY_EXISTS');
  });
});

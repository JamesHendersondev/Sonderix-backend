import { faker } from '@faker-js/faker';
import { randomUUID } from 'crypto';
import { subMinutes } from 'date-fns';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import createTestAccount, {
  findUserSession,
  genPassword,
} from 'tests/helpers/auth.helper';
import getToken from 'tests/utils/emailQueue.utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import app from '@/app';
import { env } from '@/config/env';
import type { SanitizedUser } from '@/modules/auth/auth.types';
import ErrorCodes from '@/shared/constants/error-codes';

vi.mock('@/shared/utils/storage/providers/cloudinary', () => ({
  generateSignedUploadParams: vi.fn(),
  verifyUploadResponse: vi.fn(),
  getAssetDetails: vi.fn(),
  deleteAsset: vi.fn(),
}));

const cloudinaryModule = await import(
  '@/shared/utils/storage/providers/cloudinary'
);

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
      .get('/api/v1/users/me')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${userData.accessToken}`);

    const userFetchedData: SanitizedUser = res.body.user as SanitizedUser;
    expect(res.status).toBe(200);
    expect(res.body.user).toBeDefined();

    if (
      !userFetchedData.role ||
      !userFetchedData.name ||
      !userFetchedData.email
    ) {
      throw Error('Missing or invalid fields in userData object');
    }
  });

  it('should Send Error | Auth Header Missing', async () => {
    const res = await request(app)
      .get('/api/v1/users/me')
      .set('Accept', 'application/json');

    expect(res.status).toBe(ErrorCodes.GENERAL.UNAUTHORIZED.statusCode);
    expect(res.body.message).toBe(ErrorCodes.GENERAL.UNAUTHORIZED.message);
    expect(res.body.code).toBe(ErrorCodes.GENERAL.UNAUTHORIZED.code);
  });

  it('should Send Error | Auth Token Invalid', async () => {
    const res = await request(app)
      .get('/api/v1/users/me')
      .set('Accept', 'application/json')
      .set(
        'authorization',
        `Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiJjbWdkMnJyZzMwMDAwdnZjd3BkMGt2cTlpIiwicm9sZSI6Ik1FTUJFUiIsImlhdCI6MTc1OTYzMDg4NiwiZXhwIjoxNzU5NjM0NDg2fQ.YprqYWXU_SPzCjkjaxjn3ccyVlVqmkZH5GjpHHlz6IM`
      );

    expect(res.status).toBe(ErrorCodes.AUTH.INVALID_TOKEN.statusCode);
    expect(res.body.message).toBe(ErrorCodes.AUTH.INVALID_TOKEN.message);
    expect(res.body.code).toBe(ErrorCodes.AUTH.INVALID_TOKEN.code);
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
      .get('/api/v1/users/me')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${expiredToken}`);

    expect(res.status).toBe(ErrorCodes.AUTH.TOKEN_EXPIRED.statusCode);
    expect(res.body.message).toBe(ErrorCodes.AUTH.TOKEN_EXPIRED.message);
    expect(res.body.code).toBe(ErrorCodes.AUTH.TOKEN_EXPIRED.code);
  });

  it("should successfully update the user's name when authenticated", async () => {
    const user = await createTestAccount();

    const res = await request(app)
      .patch('/api/v1/users/me')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({
        name: 'john',
      });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('User name Updated successfully');
    expect(res.body.user.name).toBe('john');
  });

  it('should return 401 Unauthorized if no token is provided', async () => {
    const user = await createTestAccount();

    const res = await request(app)
      .patch('/api/v1/users/me')
      .set('Accept', 'application/json')
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({
        name: 'john',
      });
    expect(res.status).toBe(ErrorCodes.GENERAL.UNAUTHORIZED.statusCode);
    expect(res.body.message).toBe(ErrorCodes.GENERAL.UNAUTHORIZED.message);
    expect(res.body.code).toBe(ErrorCodes.GENERAL.UNAUTHORIZED.code);
  });
  it('should return 400 Bad Request for invalid data', async () => {
    const user = await createTestAccount();

    const res = await request(app)
      .patch('/api/v1/users/me')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({
        name: 'A',
      });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe(
      'Validation error: Name must be at least 2 characters'
    );
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });
  it('should handle an empty request body gracefully', async () => {
    const user = await createTestAccount();

    const res = await request(app)
      .patch('/api/v1/users/me')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.message).toBe(
      'Validation error: At least one field must be provided for update. Available fields: name'
    );
    expect(res.body.code).toBe('VALIDATION_ERROR');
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
      .post('/api/v1/users/me/avatar-upload-url')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({
        contentType: 'image/png',
        fileSize: 1_449_272,
      });

    expect(signedUrlRes.status).toBe(200);
    expect(signedUrlRes.body).toMatchObject({
      signature: 'mock-signature',
      publicId: 'user_avatars/mock-public-id',
      folder: 'user_avatars',
      allowedFormats: ['png', 'jpg', 'jpeg'],
    });

    const confirmRes = await request(app)
      .post('/api/v1/users/me/avatar')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send(fakeCloudinaryResponse);

    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.avatarUrl).toBe(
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
      .get('/api/v1/users/me')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${user.accessToken}`);

    expect(meRes.status).toBe(200);
    expect(meRes.body.user.avatarUrl).toBe(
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
      .post('/api/v1/users/me/avatar-upload-url')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({
        contentType: 'image/png',
        fileSize: 1_449_272,
      });

    expect(signedUrlRes.status).toBe(200);

    const confirmRes = await request(app)
      .post('/api/v1/users/me/avatar')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send(fakeCloudinaryResponse);

    expect(confirmRes.status).toBe(413);
    expect(confirmRes.body.message).toBe('File exceeds the 5MB size limit.');
    expect(confirmRes.body.code).toBe(
      ErrorCodes.VALIDATION.FILE_TOO_LARGE.code
    );

    expect(mockVerifyUploadResponse).toHaveBeenCalledTimes(1);
    expect(mockGetAssetDetails).toHaveBeenCalledTimes(1);
    expect(mockDeleteAsset).toHaveBeenCalledTimes(1);
    expect(mockDeleteAsset).toHaveBeenCalledWith(
      fakeCloudinaryResponse.public_id
    );

    const meRes = await request(app)
      .get('/api/v1/users/me')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${user.accessToken}`);

    expect(meRes.status).toBe(200);
    expect(meRes.body.user.avatarUrl).toBeNull();
  });

  it('should reject the upload if the Cloudinary signature is invalid', async () => {
    mockVerifyUploadResponse.mockReturnValueOnce(false);

    const user = await createTestAccount();

    const signedUrlRes = await request(app)
      .post('/api/v1/users/me/avatar-upload-url')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({
        contentType: 'image/png',
        fileSize: 1_449_272,
      });

    expect(signedUrlRes.status).toBe(200);

    const confirmRes = await request(app)
      .post('/api/v1/users/me/avatar')
      .set('Accept', 'application/json')
      .set('authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send(fakeCloudinaryResponse);

    expect(confirmRes.status).toBe(400);
    expect(confirmRes.body.message).toBe('Invalid upload signature.');
    expect(confirmRes.body.code).toBe(ErrorCodes.GENERAL.BAD_REQUEST.code);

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
      .patch('/api/v1/users/me/password')
      .set('authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({
        currentPassword: user.password,
        newPassword: newPassword,
      });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Password updated successfully.');

    const res_login = await request(app).post('/api/v1/auth/login').send({
      email: user.email,
      password: user.password,
    });

    expect(res_login.status).toBe(ErrorCodes.AUTH.INVALID_PASSWORD.statusCode);
    expect(res_login.body.code).toBe(ErrorCodes.AUTH.INVALID_PASSWORD.code);
    expect(res_login.body.message).toBe(
      ErrorCodes.AUTH.INVALID_PASSWORD.message
    );

    const res_newLogin = await request(app).post('/api/v1/auth/login').send({
      email: user.email,
      password: newPassword,
    });

    expect(res_newLogin.status).toBe(200);
    expect(res_newLogin.body.data).toBeDefined();
    expect(res_newLogin.body.message).toBe('User Login Successfully');
  });

  it('Ensure the system rejects a password change attempt if the current password is wrong.', async () => {
    const user = await createTestAccount();

    const newPassword = genPassword();

    const res = await request(app)
      .patch('/api/v1/users/me/password')
      .set('authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({
        currentPassword: newPassword,
        newPassword: newPassword,
      });

    expect(res.status).toBe(ErrorCodes.AUTH.INVALID_PASSWORD.statusCode);
    expect(res.body.code).toBe(ErrorCodes.AUTH.INVALID_PASSWORD.code);
    expect(res.body.message).toBe(ErrorCodes.AUTH.INVALID_PASSWORD.message);
  });

  it('Prove that changing a password revokes all other active sessions.', async () => {
    const user = await createTestAccount();

    const tokenDevice1 = user.accessToken;

    const res_login = await request(app).post('/api/v1/auth/login').send({
      email: user.email,
      password: user.password,
    });

    expect(res_login.status).toBe(200);
    expect(res_login.body.data).toBeDefined();
    expect(res_login.body.message).toBe('User Login Successfully');

    const tokenDevice2 = res_login.body.data.accessToken as string;

    const newPassword = genPassword();

    const res = await request(app)
      .patch('/api/v1/users/me/password')
      .set('authorization', `Bearer ${tokenDevice1}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({
        currentPassword: user.password,
        newPassword: newPassword,
      });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Password updated successfully.');

    const res_device_1 = await request(app)
      .get('/api/v1/users/me')
      .set('authorization', `Bearer ${tokenDevice1}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie);

    expect(res_device_1.status).toBe(200);
    expect(res_device_1.body.message).toBe('User data retrieved successfully');

    const res_device_2 = await request(app)
      .get('/api/v1/users/me')
      .set('authorization', `Bearer ${tokenDevice2}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie);

    expect(res_device_2.status).toBe(
      ErrorCodes.AUTH.SESSION_NOT_FOUND.statusCode
    );
    expect(res_device_2.body.code).toBe(ErrorCodes.AUTH.SESSION_NOT_FOUND.code);
    expect(res_device_2.body.message).toBe(
      ErrorCodes.AUTH.SESSION_NOT_FOUND.message
    );
  });
  it('Verify the entire two-phase email change flow from request to confirmation', async () => {
    const user = await createTestAccount();

    const new_Email = faker.internet.email();

    const res = await request(app)
      .post('/api/v1/users/me/email')
      .set('authorization', `Bearer ${user.accessToken}`)
      .set('X-CSRF-Token', user.csrfToken)
      .set('Cookie', user.csrfCookie)
      .send({ newEmail: new_Email, currentPassword: user.password });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Verification email sent to new address.');

    const token = await getToken(new_Email, 'send-verification-email');

    const res_verify = await request(app)
      .get('/api/v1/auth/verify-email')
      .query({
        token,
      });
    expect(res_verify.status).toBe(200);
    expect(res_verify.body.message).toBe('User verified successfully');

    const res_newLogin = await request(app).post('/api/v1/auth/login').send({
      email: new_Email,
      password: user.password,
    });

    expect(res_newLogin.status).toBe(200);
    expect(res_newLogin.body.data).toBeDefined();
    expect(res_newLogin.body.message).toBe('User Login Successfully');
  });

  it('Ensure a user cannot claim an email address already registered to another user.', async () => {
    const user_A = await createTestAccount();
    const user_B = await createTestAccount();

    const res = await request(app)
      .post('/api/v1/users/me/email')
      .set('authorization', `Bearer ${user_A.accessToken}`)
      .set('X-CSRF-Token', user_A.csrfToken)
      .set('Cookie', user_A.csrfCookie)
      .send({ newEmail: user_B.email, currentPassword: user_A.password });

    expect(res.status).toBe(ErrorCodes.USER.USER_ALREADY_EXISTS.statusCode);
    expect(res.body.message).toBe(ErrorCodes.USER.USER_ALREADY_EXISTS.message);
    expect(res.body.code).toBe(ErrorCodes.USER.USER_ALREADY_EXISTS.code);
  });
});

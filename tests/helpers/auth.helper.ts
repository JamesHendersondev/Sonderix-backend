import { faker } from '@faker-js/faker';
import { Role } from '@prisma/client';
import type { Response } from 'supertest';
import request from 'supertest';

import app from '@/app';

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;
import { updateUser } from '@tests/utils/database.utils';

import { env } from '@/config/env';
import { passwordRegex } from '@/modules/account/account.dto';
import type { RegisterUserInputType } from '@/modules/auth/auth.dto';

// ============================================================================
// Types
// ============================================================================

type TestAccountReturnType = {
  id: string; // Added ID
  name: string;
  email: string;
  password: string;
  refreshTokenCookie: string;
  csrfCookie: string;
  csrfToken: string;
  accessToken: string;
  role: Role;
  userId: string; // Alias for id for convenience
};

type RegisterBody = Omit<RegisterUserInputType['body'], 'name'> & {
  name: string;
};

// ============================================================================
// Password Utilities
// ============================================================================

const genPassword = (): string => {
  const maxAttempts = 100;
  let attempts = 0;

  while (attempts < maxAttempts) {
    const pwd = faker.internet.password({
      length: 16,
      pattern: /[\d!#$%&()*@A-Z^a-z]/,
    });

    if (passwordRegex.test(pwd)) {
      return pwd;
    }
    attempts++;
  }

  throw new Error('Failed to generate valid password after maximum attempts');
};

// ============================================================================
// Cookie Utilities
// ============================================================================

const cookieParse = (res: Response, cookieName?: string): string => {
  const headerValue = res.headers['set-cookie'];

  if (!headerValue || headerValue.length === 0) {
    throw new Error('No cookies found in response headers');
  }

  const cookies: string[] = Array.isArray(headerValue)
    ? headerValue
    : [headerValue];

  if (!cookieName) {
    return cookies[0].split(';')[0];
  }

  const cookie = cookies.find((value: string) =>
    value.startsWith(`${cookieName}=`)
  );

  if (!cookie) {
    throw new Error(`Cookie "${cookieName}" not found in response headers`);
  }

  return cookie.split(';')[0];
};

const makeRegisterBody = (): RegisterBody => ({
  email: faker.internet.email().toLowerCase(),
  password: genPassword(),
  name: faker.person.firstName(),
});

// ============================================================================
// Main Test Account Creation
// ============================================================================

const createTestAccount = async (
  role: Role = Role.MEMBER
): Promise<TestAccountReturnType> => {
  const accountInformation = makeRegisterBody();

  // Step 1: Register user
  const res_register = await request(app)
    .post(`${BASE_URL}/auth/register`)
    .send(accountInformation);

  if (!res_register.body?.data) {
    throw new Error(
      `Registration failed: ${JSON.stringify(res_register.body, null, 2)}`
    );
  }

  // Step 2: Update user role and verify email (returns the user object)
  const updatedUser = await updateUser(role, accountInformation.email);

  // Step 3: Login user
  const res_login = await request(app).post(`${BASE_URL}/auth/login`).send({
    email: accountInformation.email,
    password: accountInformation.password,
  });

  if (!res_login.body?.data?.accessToken) {
    throw new Error(`Login failed: ${JSON.stringify(res_login.body, null, 2)}`);
  }

  // Step 4: Get refresh token cookie
  const refreshTokenCookie = cookieParse(res_login);

  // Step 5: Get CSRF token
  const csrfRes = await getCsrfToken(res_login.body.data.accessToken as string);

  if (typeof csrfRes.csrfToken !== 'string' || !csrfRes.csrfToken) {
    throw new Error('Failed to retrieve CSRF token for test account');
  }

  return {
    id: updatedUser.id,
    userId: updatedUser.id,
    name: accountInformation.name,
    email: accountInformation.email,
    password: accountInformation.password,
    refreshTokenCookie,
    csrfCookie: csrfRes.csrfCookie,
    csrfToken: csrfRes.csrfToken,
    accessToken: res_login.body.data.accessToken as string,
    role: updatedUser.role,
  };
};

// ============================================================================
// Addional Utils
// ============================================================================

const loginUser = async (
  body: RegisterBody | Omit<RegisterBody, 'name'>
): Promise<Response> => {
  const { email, password } = body;

  return await request(app).post(`${BASE_URL}/auth/login`).send({
    email,
    password,
  });
};

const getCsrfToken = async (
  accessToken: string
): Promise<{
  csrfCookie: string;
  csrfToken: string;
}> => {
  const csrfRes = await request(app)
    .get(`${BASE_URL}/auth/csrf-token`)
    .set('Authorization', `Bearer ${accessToken}`);

  const headerValue = csrfRes.headers['set-cookie'];

  const cookies: string[] = Array.isArray(headerValue)
    ? headerValue
    : [headerValue];

  return {
    csrfCookie: cookies[0].split(';')[0],
    csrfToken: csrfRes.body.data.csrfToken as string,
  };
};

export default createTestAccount;
export { genPassword, getCsrfToken, loginUser, makeRegisterBody };

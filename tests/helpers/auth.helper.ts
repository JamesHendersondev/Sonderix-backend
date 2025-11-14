import { faker } from '@faker-js/faker';
import type { Session, User } from '@prisma/client';
import { Role } from '@prisma/client';
import type { Response } from 'supertest';
import request from 'supertest';

import app from '@/app';
import prisma from '@/lib/prisma';
import { passwordRegex } from '@/modules/account/account.dto';
import type { RegisterUserInputType } from '@/modules/auth/auth.dto';

// Password Utils

const genPassword = (): string => {
  let pwd = '';
  while (true) {
    pwd = faker.internet.password({
      length: 16,
      pattern: /[\d!#$%&()*@A-Z^a-z]/,
    });
    if (passwordRegex.test(pwd)) return pwd;
  }
};

// Cookie Parser Util

const cookieParse = (res: Response, cookieName?: string): string => {
  try {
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
      throw new Error(`Cookie ${cookieName} not found in response headers`);
    }
    return cookie.split(';')[0];
  } catch (error) {
    console.log(error);
    throw error;
  }
};

// Database Util

const updateUser = async (role: Role, email: string): Promise<User> => {
  try {
    return await prisma.user.update({
      where: {
        email,
      },
      data: {
        emailVerified: new Date(),
        role,
      },
    });
  } catch (error) {
    console.log(error);
    throw error;
  }
};

const findUserSession = async (email: string): Promise<Session> => {
  const session = await prisma.session.findFirst({
    where: { user: { email } },
    orderBy: { createdAt: 'desc' },
  });

  if (!session) {
    throw new Error('Error: Session Not Found');
  }

  return session;
};

// New Information Util
const makeRegisterBody = (): Omit<RegisterUserInputType['body'], 'name'> & {
  name: string;
} => ({
  email: faker.internet.email(),
  password: genPassword(),
  name: faker.person.firstName(),
});

// Main Function

type TestAccountReturnType = {
  name: string;
  email: string;
  password: string;
  refreshTokenCookie: string;
  csrfCookie: string;
  csrfToken: string;
  accessToken: string;
  role: Role;
};

const createTestAccount = async (
  role: Role = Role.MEMBER
): Promise<TestAccountReturnType> => {
  try {
    const accountInformation = makeRegisterBody();

    const res_register = await request(app)
      .post('/api/v1/auth/register')
      .send(accountInformation);
    if (!res_register.body.data) {
      console.error('Error: Register User', res_register.body);
      throw new Error('Invalid register response');
    }

    const updatedUser = await updateUser(role, accountInformation.email);
    //--

    const res_login = await request(app).post('/api/v1/auth/login').send({
      email: accountInformation.email,
      password: accountInformation.password,
    });

    if (!res_login.body.data) {
      console.error('Error: Login User', res_login.body);
      throw new Error('Invalid register response');
    }

    //--

    const cookie = cookieParse(res_login);

    const csrfRes = await request(app)
      .get('/api/v1/auth/csrf-token')
      .set('Authorization', `Bearer ${res_login.body.data.accessToken}`);

    const csrfCookie = cookieParse(csrfRes, '_csrf');
    const csrfToken = csrfRes.body?.csrfToken as string;

    if (typeof csrfToken !== 'string' || !csrfToken) {
      throw new Error('Failed to retrieve CSRF token for test account');
    }

    const returnObject: TestAccountReturnType = {
      name: accountInformation.name,
      email: accountInformation.email,
      password: accountInformation.password,
      refreshTokenCookie: cookie,
      csrfCookie,
      csrfToken,
      accessToken: res_login.body.data.accessToken as string,
      role: updatedUser?.role,
    };

    return returnObject;
  } catch (error) {
    console.log(error);
    throw error;
  }
};

export default createTestAccount;
export { findUserSession, genPassword };

import { faker } from '@faker-js/faker';
import request, { Response } from 'supertest';
import { RegisterUserInputType } from '@/modules/auth/auth.dto';
import app from '../../src/app';
import prisma from '@/lib/prisma';
import { Role, Session, User } from '@prisma/client';

// Password Utils

const passwordRegex =
  /^(?=.{12,}$)(?:(?=.*\p{Ll})(?=.*\p{Lu})(?=.*\p{N})|(?=.*\p{Ll})(?=.*\p{Lu})(?=.*[\p{P}\p{S}])|(?=.*\p{Ll})(?=.*\p{N})(?=.*[\p{P}\p{S}])|(?=.*\p{Lu})(?=.*\p{N})(?=.*[\p{P}\p{S}])).+$/u;

const genPassword = (): string => {
  let pwd = '';
  while (true) {
    pwd = faker.internet.password({
      length: 16,
      pattern: /[A-Za-z0-9!@#$%^&*()]/,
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

    const cookies = Array.isArray(headerValue) ? headerValue : [headerValue];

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
      .post('/register')
      .send(accountInformation);
    if (!res_register.body.data) {
      console.error('Error: Register User', res_register.body);
      throw new Error('Invalid register response');
    }

    const updatedUser = await updateUser(role, accountInformation.email);
    //--

    const res_login = await request(app).post('/login').send({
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
      .get('/csrf-token')
      .set('Authorization', `Bearer ${res_login.body.data.accessToken}`);

    const csrfCookie = cookieParse(csrfRes, '_csrf');
    const csrfToken = csrfRes.body?.csrfToken;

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
      accessToken: res_login.body.data.accessToken,
      role: updatedUser?.role,
    };

    return returnObject;
  } catch (error) {
    console.log(error);
    throw error;
  }
};

export default createTestAccount;
export { genPassword, findUserSession };

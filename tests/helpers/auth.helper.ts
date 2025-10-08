import { faker } from '@faker-js/faker';
import request from 'supertest';
import { RegisterUserInputType } from '@/modules/auth/auth.dto';
import app from '../../src/app';
import prisma from '@/lib/prisma';
import { SanitizedUser } from '@/modules/auth/auth.types';
import { expect } from 'vitest';

const passwordRegex =
  /^(?=.{12,}$)(?:(?=.*\p{Ll})(?=.*\p{Lu})(?=.*\p{N})|(?=.*\p{Ll})(?=.*\p{Lu})(?=.*[\p{P}\p{S}])|(?=.*\p{Ll})(?=.*\p{N})(?=.*[\p{P}\p{S}])|(?=.*\p{Lu})(?=.*\p{N})(?=.*[\p{P}\p{S}])).+$/u;

const genPassword = (): string => {
  const pwd = faker.internet.password({
    length: 16,
    pattern: /[A-Za-z0-9!@#$%^&*()]/,
  });
  return passwordRegex.test(pwd) ? pwd : genPassword();
};

type adminData = {
  email: string;
  password: string;
  accessToken: string;
  refreshTokenCookie: string;
};

const getAuthAgent = async (
  isAdmin: boolean = false
): Promise<{
  userId: string;
  accessToken: string;
  refreshTokenCookie: string;
  admin: adminData;
  body: Omit<RegisterUserInputType['body'], 'name'>;
}> => {
  const body: RegisterUserInputType['body'] = {
    email: faker.internet.email(),
    password: genPassword(),
    name: faker.person.firstName(),
  };

  const userRegister = await request(app).post('/register').send(body);

  await prisma.user.update({
    where: {
      email: userRegister.body.data.email,
      id: userRegister.body.data.id,
    },
    data: {
      emailVerified: new Date(),
    },
  });

  delete body.name;

  const userLogin = await request(app).post('/login').send(body);

  const userData: SanitizedUser = userRegister.body.data;

  expect(userRegister.status).toBe(201);
  expect(userRegister.body).toBeDefined();
  expect(userRegister.body.message).toBe('User registered successfully');
  expect(userLogin.status).toBe(200);
  expect(userLogin.body.message).toBe('User Login Successfully');
  expect(userLogin.body.data.tfaRequired).toBe(false);
  expect(typeof userLogin.body.data.accessToken).toBe('string');

  if (
    !userData.createdAt ||
    !userData.email ||
    !userData.id ||
    !userData.role ||
    !userData.updatedAt
  ) {
    throw Error('Missing or invalid fields in userData object');
  }

  const cookies = userLogin.headers['set-cookie'];

  expect(cookies).toBeDefined();
  expect(cookies[0]).toContain(process.env.COOKIE_REFRESH_NAME);

  const adminData: adminData = {
    email: '',
    password: '',
    accessToken: '',
    refreshTokenCookie: '',
  };

  if (isAdmin) {
    const admin: RegisterUserInputType['body'] = {
      email: faker.internet.email(),
      password: genPassword(),
      name: faker.person.firstName(),
    };

    const adminRegister = await request(app).post('/register').send(admin);

    expect(adminRegister.status).toBe(201);
    expect(adminRegister.body).toBeDefined();
    expect(adminRegister.body.message).toBe('User registered successfully');

    delete admin.name;

    await prisma.user.update({
      where: {
        email: admin.email,
      },
      data: {
        emailVerified: new Date(),
        role: 'ADMIN',
      },
    });

    const adminLogin = await request(app).post('/login').send(admin);

    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.message).toBe('User Login Successfully');
    expect(adminLogin.body.data.tfaRequired).toBe(false);

    const adminCookies = adminLogin.headers['set-cookie'];

    expect(adminCookies).toBeDefined();
    expect(adminCookies[0]).toContain(process.env.COOKIE_REFRESH_NAME);

    adminData.email = admin.email;
    adminData.password = admin.password;
    adminData.accessToken = adminLogin.body.data.accessToken;
    adminData.refreshTokenCookie = adminCookies[0].split(';')[0];
  }

  return {
    userId: userData.id,
    accessToken: userLogin.body.data.accessToken,
    refreshTokenCookie: cookies[0].split(';')[0],
    body: body,
    admin: adminData,
  };
};

export default getAuthAgent;
export { genPassword };

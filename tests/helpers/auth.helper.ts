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

const getAuthAgent = async (): Promise<{
  userId: string;
  accessToken: string;
  refreshTokenCookie: string;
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

  return {
    userId: userData.id,
    accessToken: userLogin.body.data.accessToken,
    refreshTokenCookie: cookies[0].split(';')[0],
    body: body,
  };
};

export default getAuthAgent;
export { genPassword };

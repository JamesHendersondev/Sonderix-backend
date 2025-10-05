import { faker } from '@faker-js/faker/.';
import request from 'supertest';
import { RegisterUserInputType } from '@/modules/auth/auth.dto';
import app from '../../src/app';
import prisma from '@/lib/prisma';
import { SanitizedUser } from '@/modules/auth/auth.types';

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
}> => {
  const body: RegisterUserInputType['body'] = {
    email: faker.internet.email(),
    password: genPassword(),
    name: faker.person.firstName(),
  };

  const userRegister = await request(app).post('/register').send(body);

  await prisma.user.update({
    where: { email: body.email },
    data: {
      emailVerified: new Date(),
    },
  });
  delete body.name;

  const userLogin = await request(app).post('/login').send(body);

  const userData: SanitizedUser = userRegister.body.data;

  if (!userData || userLogin.body.data) {
    throw new Error('User Data Or User Access Token Does not Received');
  }

  return { userId: userData.id, accessToken: userLogin.body.data };
};

export default getAuthAgent;

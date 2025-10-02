import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../src/app';
import { RegisterUserInputType } from '@/modules/auth/auth.dto';
import type { SanitizedUser } from '@/modules/auth/auth.types';
import prisma from '@/lib/prisma';

describe('auth e2e flow', () => {
  it('should register a new user successfully with valid data', async () => {
    await prisma.user.deleteMany();

    const body: RegisterUserInputType['body'] = {
      email: 'johndue@email.com',
      password: 'john_due123#',
      name: 'john Due',
    };

    const user = await request(app).post('/register').send(body);

    const userData: SanitizedUser = user.body.data;

    expect(user.status).toBe(201);
    expect(user.body).toBeDefined();
    expect(user.body.message).toBe('User registered successfully');

    if (
      !userData.createdAt ||
      !userData.email ||
      !userData.id ||
      !userData.role ||
      !userData.updatedAt
    ) {
      throw Error('Missing or invalid fields in userData object');
    }
  });
});

import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../src/app';
import { RegisterUserInputType } from '@/modules/auth/auth.dto';
import type { SanitizedUser } from '@/modules/auth/auth.types';
import { faker } from '@faker-js/faker';

describe('auth e2e flow', () => {
  it('should register a new user successfully with valid data', async () => {
    const body: RegisterUserInputType['body'] = {
      email: faker.internet.email(),
      password: faker.internet.password(),
      name: faker.person.firstName(),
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

  it('should return 409 Conflict when email is already taken', async () => {
    const body: RegisterUserInputType['body'] = {
      email: faker.internet.email(),
      password: faker.internet.password(),
      name: faker.person.firstName(),
    };

    await request(app).post('/register').send(body);
    const user = await request(app).post('/register').send(body);

    expect(user.status).toBe(409);

    expect(typeof user.body).toBe('object');

    expect(user.body.message).toBe(
      'A user with this identifier already exists.'
    );
    expect(user.body.code).toBe('USER_ALREADY_EXISTS');
  });

  it('should return 400 Bad Request for invalid email', async () => {
    const body: RegisterUserInputType['body'] = {
      email: faker.person.firstName(),
      password: faker.internet.password(),
      name: faker.person.firstName(),
    };

    await request(app).post('/register').send(body);
    const user = await request(app).post('/register').send(body);

    expect(user.status).toBe(400);

    expect(user.body.message).toBe('Validation error: Invalid email address');
    expect(user.body.code).toBe('VALIDATION_ERROR');
  });
});

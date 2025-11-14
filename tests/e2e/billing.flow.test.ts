import { randomUUID } from 'node:crypto';

import { Plan, SubscriptionStatus } from '@prisma/client';
import request from 'supertest';
import createTestAccount from 'tests/helpers/auth.helper';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import app from '@/app';
import prisma from '@/lib/prisma';
import { userGuardService } from '@/modules/users/user-guard.service';

const { createSessionSpy, createCustomerSpy } = vi.hoisted(() => ({
  createSessionSpy: vi.fn().mockResolvedValue({
    id: 'cs_test_123',
    url: 'https://example.test/checkout',
  }),
  createCustomerSpy: vi.fn().mockResolvedValue({
    id: 'cus_test_123',
  }),
}));

vi.mock('stripe', () => {
  const StripeCtor = vi.fn(() => ({
    customers: {
      create: createCustomerSpy,
    },
    checkout: {
      sessions: {
        create: createSessionSpy,
      },
    },
  }));
  return { default: StripeCtor };
});

describe('Test Suite for Billing Endpoints', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createSessionSpy.mockResolvedValue({
      id: 'cs_test_123',
      url: 'https://example.test/checkout',
    });
    createCustomerSpy.mockResolvedValue({
      id: 'cus_test_123',
    });
  });

  it('should create a Stripe checkout session for an authenticated user', async () => {
    const agent = await createTestAccount();
    const cookieHeader = `${agent.refreshTokenCookie}; ${agent.csrfCookie}`;

    const res = await request(app)
      .post('/api/v1/billing/create-checkout-session')
      .set('Authorization', `Bearer ${agent.accessToken}`)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', agent.csrfToken)
      .send({ plan: 'PRO' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual(
      expect.objectContaining({ url: 'https://example.test/checkout' })
    );
  });

  it('should deny access to a pro feature for a user without a subscription', async () => {
    const agent = await createTestAccount();

    const res = await request(app)
      .get('/api/v1/billing/pro-feature')
      .set('Authorization', `Bearer ${agent.accessToken}`);

    expect(res.status).toBe(403);
  });

  it('should grant access to a pro feature for a user with an active PRO subscription', async () => {
    const agent = await createTestAccount();
    const user = await userGuardService.requireUser({ email: agent.email });

    await prisma.subscription.create({
      data: {
        userId: user.id,
        plan: Plan.PRO,
        status: SubscriptionStatus.ACTIVE,
        stripeSubscriptionId: `sub_${randomUUID()}`,
        currentPeriodEnd: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    const res = await request(app)
      .get('/api/v1/billing/pro-feature')
      .set('Authorization', `Bearer ${agent.accessToken}`);

    expect(res.status).toBe(200);
  });
});

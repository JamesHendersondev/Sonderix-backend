import { randomUUID } from 'node:crypto';

import { Plan, SubscriptionStatus } from '@prisma/client';
import createTestAccount from 'tests/helpers/auth.helper';
import validateResponse from 'tests/utils/responseValidate';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import prisma from '@/lib/prisma';
import { userGuardService } from '@/modules/users/user-guard.service';

import request from '../utils/Wrapper/request';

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

    const res = await request('billing.createCheckoutSession')
      .set('Authorization', agent.accessToken)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', agent.csrfToken)
      .send({ plan: 'PRO' });

    validateResponse(res, 'S-BILLING.CHECKOUT_SESSION_CREATED');

    expect(res.body).toEqual(
      expect.objectContaining({ url: 'https://example.test/checkout' })
    );
  });

  it('should deny access to a pro feature for a user without a subscription', async () => {
    const agent = await createTestAccount();

    const res = await request('billing.proFeature').set(
      'Authorization',
      agent.accessToken
    );

    validateResponse(res, 'E-BILLING.INSUFFICIENT_SUBSCRIPTION');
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

    const res = await request('billing.proFeature').set(
      'Authorization',
      agent.accessToken
    );

    validateResponse(res, 'S-BILLING.PRO_FEATURE_ACCESSED');
  });
});

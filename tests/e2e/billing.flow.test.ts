import { randomUUID } from 'node:crypto';

import { Plan, SubscriptionStatus } from '@prisma/client';
import createTestAccount from 'tests/helpers/auth.helper';
import validateResponse from 'tests/utils/responseValidate';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import prisma from '@/lib/prisma';
import { userGuardService } from '@/modules/users/user-guard.service';

import request from '../utils/Wrapper/request';

const { createSessionSpy, createCustomerSpy } = vi.hoisted(() => ({
  createSessionSpy: vi.fn(),
  createCustomerSpy: vi.fn(),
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
      object: 'checkout.session',
      mode: 'subscription',
    });
    createCustomerSpy.mockResolvedValue({
      id: 'cus_test_123',
      object: 'customer',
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

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      code: 'CHECKOUT_URL_GENERATED',
      message: 'Checkout session created successfully.',
      sendFields: {
        url: 'https://example.test/checkout',
      },
    });

    expect(createSessionSpy).toHaveBeenCalledTimes(1);
    expect(createSessionSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        customer: 'cus_test_123',
        mode: 'subscription',
      })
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

import { randomUUID } from 'node:crypto';

import { Plan, SubscriptionStatus } from '@prisma/client';
import createTestAccount from 'tests/helpers/auth.helper';
import validateResponse from 'tests/utils/responseValidate';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  billingRepository,
  billingService,
  userGuardService,
} from '@/dependencies';
import prisma from '@/lib/prisma';

import request from '../utils/Wrapper/request';

// -----------------------------------------------------------------------------
// Mocks
// -----------------------------------------------------------------------------

const { createSessionSpy, createCustomerSpy, constructEventSpy } = vi.hoisted(
  () => ({
    createSessionSpy: vi.fn(),
    createCustomerSpy: vi.fn(),
    constructEventSpy: vi.fn(),
  })
);

vi.mock('stripe', () => {
  return {
    default: vi.fn(() => ({
      customers: {
        create: createCustomerSpy,
      },
      checkout: {
        sessions: {
          create: createSessionSpy,
        },
      },
      webhooks: {
        constructEvent: constructEventSpy,
      },
    })),
  };
});

// -----------------------------------------------------------------------------
// Tests
// -----------------------------------------------------------------------------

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

    validateResponse(res, 'S-BILLING.CHECKOUT_SESSION_CREATED');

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

  it('Should reject access to Pro Subscription resources due to expired plan.', async () => {
    const agent = await createTestAccount();

    const mockSubscription = {
      id: 'sub_123',
      userId: 'user_456',
      createdAt: new Date('2025-01-01'),
      updatedAt: new Date('2025-01-02'),
      stripeSubscriptionId: 'stripe_789',
      plan: Plan.PRO,
      status: SubscriptionStatus.CANCELED,
      currentPeriodEnd: new Date('2025-12-31'),
    };

    // Spy on the repository instance directly
    const findSubscriptionSpy = vi
      .spyOn(billingRepository, 'findSubscriptionByUserId')
      .mockResolvedValue(mockSubscription);

    const res = await request('billing.proFeature').set(
      'Authorization',
      agent.accessToken
    );

    expect(findSubscriptionSpy).toHaveBeenCalled();

    validateResponse(res, 'E-BILLING.SUBSCRIPTION_EXPIRED');
  });

  it('Should return error when Checkout Session creation fails (no URL returned).', async () => {
    const agent = await createTestAccount();
    const cookieHeader = `${agent.refreshTokenCookie}; ${agent.csrfCookie}`;

    createSessionSpy.mockResolvedValueOnce({
      id: 'cs_test_456',
      url: null,
      object: 'checkout.session',
      mode: 'subscription',
    });

    const res = await request('billing.createCheckoutSession')
      .set('Authorization', agent.accessToken)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', agent.csrfToken)
      .send({ plan: 'PRO' });

    validateResponse(res, 'E-BILLING.CHECKOUT_SESSION_FAILED');
  });

  // ---------------------------------------------------------
  // WEBHOOK TESTS
  // ---------------------------------------------------------

  describe('Stripe Webhook Handling', () => {
    it('should process a valid webhook event and return 200', async () => {
      const mockEvent = { id: 'evt_test_123', type: 'invoice.paid' };
      constructEventSpy.mockReturnValue(mockEvent);

      // Spy on the service instance directly
      const processWebhookSpy = vi.spyOn(billingService, 'processWebhookEvent');
      // We don't mockResolvedValue here because we want the real controller to call the real service,
      // but we want to verify the service was called.
      // Alternatively, if we want to skip logic, we can mockImplementation.
      processWebhookSpy.mockResolvedValue(undefined);

      const res = await request()
        .post('/billing/stripe')
        .set('stripe-signature', 'valid_signature')
        .set('Content-Type', 'application/json')
        .send({ some: 'data' });

      validateResponse(res, 'S-BILLING.WEBHOOK_RECEIVED');

      expect(constructEventSpy).toHaveBeenCalled();
      expect(processWebhookSpy).toHaveBeenCalledWith(mockEvent);
    });

    it('should throw error when Stripe Signature header is missing', async () => {
      const processWebhookSpy = vi.spyOn(billingService, 'processWebhookEvent');

      const res = await request()
        .post('/billing/stripe')
        .send({ some: 'data' });

      validateResponse(res, 'E-VALIDATION.INVALID_WEBHOOK_SIGNATURE');

      expect(processWebhookSpy).not.toHaveBeenCalled();
    });

    it('should throw error when Stripe Signature verification fails', async () => {
      const processWebhookSpy = vi.spyOn(billingService, 'processWebhookEvent');

      constructEventSpy.mockImplementation(() => {
        throw new Error('Invalid Signature');
      });

      const res = await request()
        .post('/billing/stripe')
        .set('stripe-signature', 'invalid_signature')
        .send({ some: 'data' });

      validateResponse(res, 'E-VALIDATION.INVALID_WEBHOOK_SIGNATURE');

      expect(processWebhookSpy).not.toHaveBeenCalled();
    });
  });
});

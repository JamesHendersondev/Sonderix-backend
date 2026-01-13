import { randomUUID } from 'node:crypto';

import { Plan, SubscriptionStatus } from '@prisma/client';
import request from 'supertest';
import createTestAccount from 'tests/helpers/auth.helper';
import validateResponse from 'tests/utils/responseValidate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import app from '@/app';

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;
import { container } from 'tsyringe';

import { env } from '@/config/env';
import prisma from '@/lib/prisma';
import { BillingRepository } from '@/modules/billing/billing.repository';
import { BillingService } from '@/modules/billing/billing.service';
import { UserGuardService } from '@/modules/users/user-guard.service';

const billingRepository = container.resolve(BillingRepository);
const billingService = container.resolve(BillingService);
const userGuardService = container.resolve(UserGuardService);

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

    const res = await request(app)
      .post(`${BASE_URL}/billing/create-checkout-session`)
      .set('Authorization', `Bearer ${agent.accessToken}`)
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

    const res = await request(app)
      .get(`${BASE_URL}/billing/pro-feature`)
      .set('Authorization', `Bearer ${agent.accessToken}`)
      .set('Cookie', agent.csrfCookie)
      .set('X-CSRF-Token', agent.csrfToken);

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

    const res = await request(app)
      .get(`${BASE_URL}/billing/pro-feature`)
      .set('Authorization', `Bearer ${agent.accessToken}`)
      .set('Cookie', agent.csrfCookie)
      .set('X-CSRF-Token', agent.csrfToken);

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

    const findSubscriptionSpy = vi
      .spyOn(billingRepository, 'findSubscriptionByUserId')
      .mockResolvedValue(mockSubscription);

    const res = await request(app)
      .get(`${BASE_URL}/billing/pro-feature`)
      .set('Authorization', `Bearer ${agent.accessToken}`)
      .set('Cookie', agent.csrfCookie)
      .set('X-CSRF-Token', agent.csrfToken);

    expect(findSubscriptionSpy).toHaveBeenCalled();

    validateResponse(res, 'E-BILLING.SUBSCRIPTION_EXPIRED');
  });

  it('Should return error when Checkout Session creation fails (no URL returned).', async () => {
    const agent = await createTestAccount();
    const cookieHeader = `${agent.refreshTokenCookie}; ${agent.csrfCookie}`;

    const uniqueCustomerId = `cus_test_${Date.now()}`;

    createCustomerSpy.mockResolvedValueOnce({
      id: uniqueCustomerId,
      object: 'customer',
    });

    createSessionSpy.mockResolvedValueOnce({
      id: 'cs_test_456',
      url: null,
      object: 'checkout.session',
      mode: 'subscription',
    });

    const res = await request(app)
      .post(`${BASE_URL}/billing/create-checkout-session`)
      .set('Authorization', `Bearer ${agent.accessToken}`)
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', agent.csrfToken)
      .send({ plan: 'PRO' });

    validateResponse(res, 'E-BILLING.CHECKOUT_SESSION_FAILED');
  });

  // ---------------------------------------------------------
  // WEBHOOK TESTS
  // ---- -----------------------------------------------------

  describe('Stripe Webhook Handling', () => {
    let processWebhookSpy: any;

    beforeEach(() => {
      processWebhookSpy = vi
        .spyOn(BillingService.prototype, 'processWebhookEvent')
        .mockResolvedValue(undefined);
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });
    it('should process a valid webhook event and return 200', async () => {
      const mockEvent = {
        id: 'evt_test_123',
        object: 'event',
        type: 'invoice.paid',
        data: {
          object: {
            id: 'in_test_123',
            object: 'invoice',
            customer: 'cus_test_123',
            subscription: 'sub_test_123',
            amount_paid: 1000,
            currency: 'usd',
          },
        },
      };

      constructEventSpy.mockReturnValue(mockEvent);

      const res = await request(app)
        .post(`${BASE_URL}/billing/stripe`)
        .set('stripe-signature', 'valid_signature')
        .set('Content-Type', 'application/json')
        .send({ some: 'data' });

      validateResponse(res, 'S-BILLING.WEBHOOK_RECEIVED');

      expect(constructEventSpy).toHaveBeenCalled();
      expect(processWebhookSpy).toHaveBeenCalledWith(mockEvent);
    });

    it('should throw error when Stripe Signature header is missing', async () => {
      const processWebhookSpy = vi.spyOn(billingService, 'processWebhookEvent');

      const res = await request(app)
        .post(`${BASE_URL}/billing/stripe`)
        .send({ some: 'data' });

      validateResponse(res, 'E-VALIDATION.INVALID_WEBHOOK_SIGNATURE');

      expect(processWebhookSpy).not.toHaveBeenCalled();
    });

    it('should throw error when Stripe Signature verification fails', async () => {
      const processWebhookSpy = vi.spyOn(billingService, 'processWebhookEvent');

      constructEventSpy.mockImplementation(() => {
        throw new Error('Invalid Signature');
      });

      const res = await request(app)
        .post(`${BASE_URL}/billing/stripe`)
        .set('stripe-signature', 'invalid_signature')
        .send({ some: 'data' });

      validateResponse(res, 'E-VALIDATION.INVALID_WEBHOOK_SIGNATURE');

      expect(processWebhookSpy).not.toHaveBeenCalled();
    });
  });

  describe('Stripe Webhook Database Side-Effects', () => {
    it('should return 200 (graceful ignore) to Stripe if user is missing', async () => {
      const missingCustomerId = `cus_missing_${randomUUID()}`;
      const fakeSubscriptionId = `sub_missing_${randomUUID()}`;

      const mockEvent = {
        id: `evt_missing_${randomUUID()}`,
        object: 'event',
        type: 'customer.subscription.created',
        data: {
          object: {
            id: fakeSubscriptionId,
            customer: missingCustomerId,
            status: 'active',
            items: {
              data: [
                {
                  price: { lookup_key: 'pro_plan' },
                  current_period_end: Math.floor(Date.now() / 1000) + 3600,
                },
              ],
            },
          },
        },
      };

      constructEventSpy.mockReturnValue(mockEvent as any);

      const res = await request(app)
        .post(`${BASE_URL}/billing/stripe`)
        .set('stripe-signature', 'valid')
        .send({});

      expect(res.status).toBe(200);
    });

    beforeEach(() => {
      vi.restoreAllMocks();
    });

    it('Subscription Cancellation: Webhook should update DB status to CANCELED', async () => {
      const agent = await createTestAccount();
      const user = await userGuardService.requireUser({ email: agent.email });
      const fakeSubId = `sub_cancel_${Date.now()}`;

      await prisma.subscription.create({
        data: {
          userId: user.id,
          plan: Plan.PRO,
          status: SubscriptionStatus.ACTIVE,
          stripeSubscriptionId: fakeSubId,
          currentPeriodEnd: new Date(Date.now() + 100000),
        },
      });

      const mockEvent = {
        id: `evt_${Date.now()}`,
        object: 'event',
        type: 'customer.subscription.deleted',
        data: {
          object: {
            id: fakeSubId,
            customer: 'cus_test_123',
            status: 'canceled',
            items: {
              data: [
                {
                  price: { lookup_key: 'pro_plan' },
                  current_period_end: Math.floor(Date.now() / 1000),
                },
              ],
            },
          },
        },
      };

      constructEventSpy.mockReturnValue(mockEvent as any);

      const res = await request(app)
        .post(`${BASE_URL}/billing/stripe`)
        .set('stripe-signature', 'valid')
        .send({ type: 'dummy' });

      validateResponse(res, 'S-BILLING.WEBHOOK_RECEIVED');

      const updatedSub = await prisma.subscription.findUnique({
        where: { stripeSubscriptionId: fakeSubId },
      });

      expect(updatedSub?.status).toBe(SubscriptionStatus.CANCELED);
    });

    it('should be idempotent (handle duplicate webhook events gracefully)', async () => {
      const agent = await createTestAccount();
      const user = await userGuardService.requireUser({ email: agent.email });
      const fakeSubId = `sub_idempotency_${Date.now()}`;

      await prisma.subscription.create({
        data: {
          userId: user.id,
          plan: Plan.PRO,
          status: SubscriptionStatus.ACTIVE,
          stripeSubscriptionId: fakeSubId,
          currentPeriodEnd: new Date(),
        },
      });

      const mockEvent = {
        id: `evt_duplicate_${Date.now()}`,
        object: 'event',
        type: 'customer.subscription.deleted',
        data: {
          object: {
            id: fakeSubId,
            customer: 'cus_test_123',
            status: 'canceled',
            items: {
              data: [
                {
                  price: { lookup_key: 'pro_plan' },
                  current_period_end: Math.floor(Date.now() / 1000),
                },
              ],
            },
          },
        },
      };

      constructEventSpy.mockReturnValue(mockEvent as any);

      const req1 = request(app)
        .post(`${BASE_URL}/billing/stripe`)
        .set('stripe-signature', 'valid')
        .send({});

      const req2 = request(app)
        .post(`${BASE_URL}/billing/stripe`)
        .set('stripe-signature', 'valid')
        .send({});

      const [res1, res2] = await Promise.all([req1, req2]);

      validateResponse(res1, 'S-BILLING.WEBHOOK_RECEIVED');
      validateResponse(res2, 'S-BILLING.WEBHOOK_RECEIVED');
    });
  });
});

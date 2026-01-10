import { Plan, Role, SubscriptionStatus } from '@prisma/client';
import request from 'supertest';
import createTestAccount from 'tests/helpers/auth.helper';
import validateResponse from 'tests/utils/responseValidate';
import { describe, expect, it } from 'vitest';

import app from '@/app';
import { env } from '@/config/env';
import prisma from '@/lib/prisma';

const BASE_URL = env.TEST_DEFAULT_BASE_PATH;

const deleteOtherAdmins = async (keepAdminId: string) => {
  const otherAdmins = await prisma.user.findMany({
    where: {
      role: Role.ADMIN,
      id: { not: keepAdminId },
    },
    select: { id: true },
  });

  const ids = otherAdmins.map((u) => u.id);

  if (ids.length === 0) return;

  await prisma.session.deleteMany({ where: { userId: { in: ids } } });
  await prisma.authenticator.deleteMany({ where: { userId: { in: ids } } });
  await prisma.subscription.deleteMany({ where: { userId: { in: ids } } });
  await prisma.verificationToken.deleteMany({
    where: { identifier: { in: ids } },
  });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
};

describe('Test Suite for Admin User Listing', () => {
  it('should allow an ADMIN user to list all users', async () => {
    await createTestAccount();
    const admin = await createTestAccount('ADMIN');

    const res = await request(app)
      .get(`${BASE_URL}/admin/users`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .set('Cookie', admin.refreshTokenCookie);

    validateResponse(res, 'S-ADMIN.USERS_LISTED');
  });
  it('should return 403 Forbidden for a MEMBER user', async () => {
    await createTestAccount();
    const user_2 = await createTestAccount('MEMBER');

    const res = await request(app)
      .get(`${BASE_URL}/admin/users`)
      .set('Authorization', `Bearer ${user_2.accessToken}`)
      .set('Cookie', user_2.refreshTokenCookie);

    validateResponse(res, 'E-GENERAL.FORBIDDEN');
  });
});

describe('Admin Lifecycle & Management', () => {
  it('Happy Path: Admin updates a user profile', async () => {
    const admin = await createTestAccount('ADMIN');
    const member = await createTestAccount('MEMBER');

    const memberRecord = await prisma.user.findUniqueOrThrow({
      where: { email: member.email },
    });

    const res = await request(app)
      .patch(`${BASE_URL}/admin/users/${memberRecord.id}`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .set('Cookie', `${admin.refreshTokenCookie}; ${admin.csrfCookie}`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ name: 'Updated Name by Admin' });

    validateResponse(res, 'S-ADMIN.USER_UPDATED');
    expect(res.body.data.user.name).toBe('Updated Name by Admin');

    const updatedRecord = await prisma.user.findUnique({
      where: { id: memberRecord.id },
    });
    expect(updatedRecord?.name).toBe('Updated Name by Admin');
  });

  it('Happy Path: Admin unlocks a locked user', async () => {
    const admin = await createTestAccount('ADMIN');
    const member = await createTestAccount('MEMBER');

    const memberRecord = await prisma.user.findUniqueOrThrow({
      where: { email: member.email },
    });

    await prisma.user.update({
      where: { id: memberRecord.id },
      data: {
        status: 'LOCKED',
        failedLoginAttempts: 5,
        lastFailedLoginAt: new Date(),
      },
    });

    const res = await request(app)
      .post(`${BASE_URL}/admin/users/${memberRecord.id}/unlock`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .set('Cookie', `${admin.refreshTokenCookie}; ${admin.csrfCookie}`)
      .set('X-CSRF-Token', admin.csrfToken);

    validateResponse(res, 'S-ADMIN.USER_UNLOCKED');

    const updatedRecord = await prisma.user.findUnique({
      where: { id: memberRecord.id },
    });
    expect(updatedRecord?.status).toBe('ACTIVE');
    expect(updatedRecord?.failedLoginAttempts).toBe(0);
  });

  it('Happy Path: Admin manually verifies a user', async () => {
    const admin = await createTestAccount('ADMIN');
    const member = await createTestAccount('MEMBER');

    const memberRecord = await prisma.user.findUniqueOrThrow({
      where: { email: member.email },
    });

    await prisma.user.update({
      where: { id: memberRecord.id },
      data: { emailVerified: null },
    });

    const res = await request(app)
      .post(`${BASE_URL}/admin/users/${memberRecord.id}/force-verify`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .set('Cookie', `${admin.refreshTokenCookie}; ${admin.csrfCookie}`)
      .set('X-CSRF-Token', admin.csrfToken);

    validateResponse(res, 'S-ADMIN.USER_VERIFIED');

    const updatedRecord = await prisma.user.findUnique({
      where: { id: memberRecord.id },
    });
    expect(updatedRecord?.emailVerified).not.toBeNull();
  });

  it('Happy Path: Admin deletes a user (Cascading)', async () => {
    const admin = await createTestAccount('ADMIN');
    const member = await createTestAccount('MEMBER');

    const memberRecord = await prisma.user.findUniqueOrThrow({
      where: { email: member.email },
    });

    await prisma.subscription.create({
      data: {
        userId: memberRecord.id,
        stripeSubscriptionId: 'sub_test_delete',
        plan: Plan.PRO,
        status: SubscriptionStatus.ACTIVE,
        currentPeriodEnd: new Date(),
      },
    });

    const res = await request(app)
      .delete(`${BASE_URL}/admin/users/${memberRecord.id}`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .set('Cookie', `${admin.refreshTokenCookie}; ${admin.csrfCookie}`)
      .set('X-CSRF-Token', admin.csrfToken);

    validateResponse(res, 'S-ADMIN.USER_DELETED');

    const deletedUser = await prisma.user.findUnique({
      where: { id: memberRecord.id },
    });
    const deletedSub = await prisma.subscription.findUnique({
      where: { userId: memberRecord.id },
    });

    expect(deletedUser).toBeNull();
    expect(deletedSub).toBeNull();
  });

  it('Security Guardrail: The "Last Admin" Protection (Demotion)', async () => {
    const admin = await createTestAccount('ADMIN');

    const adminRecord = await prisma.user.findUniqueOrThrow({
      where: { email: admin.email },
    });

    await deleteOtherAdmins(adminRecord.id);

    const res = await request(app)
      .patch(`${BASE_URL}/admin/users/${adminRecord.id}`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .set('Cookie', `${admin.refreshTokenCookie}; ${admin.csrfCookie}`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ role: 'MEMBER' });

    validateResponse(res, 'E-ADMIN.CANNOT_REMOVE_LAST_ADMIN');

    const checkRecord = await prisma.user.findUnique({
      where: { id: adminRecord.id },
    });
    expect(checkRecord?.role).toBe(Role.ADMIN);
  });

  it('Security Guardrail: The "Last Admin" Protection (Deletion)', async () => {
    const admin = await createTestAccount('ADMIN');

    const adminRecord = await prisma.user.findUniqueOrThrow({
      where: { email: admin.email },
    });

    await deleteOtherAdmins(adminRecord.id);

    const res = await request(app)
      .delete(`${BASE_URL}/admin/users/${adminRecord.id}`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .set('Cookie', `${admin.refreshTokenCookie}; ${admin.csrfCookie}`)
      .set('X-CSRF-Token', admin.csrfToken);

    validateResponse(res, 'E-ADMIN.CANNOT_REMOVE_LAST_ADMIN');

    const checkRecord = await prisma.user.findUnique({
      where: { id: adminRecord.id },
    });
    expect(checkRecord).not.toBeNull();
  });
});

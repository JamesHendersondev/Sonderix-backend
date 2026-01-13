import { Plan, Role, SubscriptionStatus } from '@prisma/client';
import request from 'supertest';
import createTestAccount from 'tests/helpers/auth.helper';
import validateResponse from 'tests/utils/responseValidate';
import { describe, expect, it } from 'vitest';

import app from '@/app';
import { env } from '@/config/env';
import prisma from '@/lib/prisma';
import { AuditAction } from '@/modules/audit/audit.types';
import { hashPassword } from '@/shared/utils/password';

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

  it('Happy Path: Admin deletes a user (Cascading) and Audit Log persists', async () => {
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

    // Verify Audit Log
    const auditLog = await prisma.auditLog.findFirst({
      where: {
        action: AuditAction.ADMIN_USER_DELETE,
        targetId: memberRecord.id,
      },
    });

    expect(auditLog).toBeDefined();
    expect(auditLog?.targetId).toBe(memberRecord.id);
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

describe('Admin Advanced Querying', () => {
  it('Pagination Enforcement', async () => {
    await prisma.session.deleteMany();
    await prisma.authenticator.deleteMany();
    await prisma.subscription.deleteMany();
    await prisma.verificationToken.deleteMany();
    await prisma.user.deleteMany();

    const admin = await createTestAccount('ADMIN');

    const hashedPwd = await hashPassword('TestPass123!');
    const usersData = Array.from({ length: 15 }, (_, i) => ({
      email: `pagination${i}@test.com`,
      hashedPassword: hashedPwd,
      name: `User ${i}`,
    }));

    await prisma.user.createMany({ data: usersData });

    const res = await request(app)
      .get(`${BASE_URL}/admin/users`)
      .query({ limit: 10, page: 2 })
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .set('Cookie', admin.refreshTokenCookie);

    validateResponse(res, 'S-ADMIN.USERS_LISTED');

    expect(res.body.data.pagination.totalUsers).toBe(16);
    expect(res.body.data.pagination.totalPages).toBe(2);
    expect(res.body.data.data.length).toBe(6);
  });

  it('Search Filtering', async () => {
    const admin = await createTestAccount('ADMIN');
    const hashedPwd = await hashPassword('TestPass123!');

    await prisma.user.create({
      data: {
        email: 'alice@wonderland.com',
        name: 'Alice Liddell',
        hashedPassword: hashedPwd,
      },
    });

    await prisma.user.create({
      data: {
        email: 'bob@builder.com',
        name: 'Bob Builder',
        hashedPassword: hashedPwd,
      },
    });

    const res = await request(app)
      .get(`${BASE_URL}/admin/users`)
      .query({ search: 'Alice' })
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .set('Cookie', admin.refreshTokenCookie);

    validateResponse(res, 'S-ADMIN.USERS_LISTED');

    const data = res.body.data.data as { name: string | null }[];
    const names = data.map((u) => u.name);
    expect(names).toContain('Alice Liddell');
    expect(names).not.toContain('Bob Builder');
  });

  it('Role Filtering', async () => {
    const admin = await createTestAccount('ADMIN');

    await createTestAccount('MEMBER');

    const res = await request(app)
      .get(`${BASE_URL}/admin/users`)
      .query({ role: 'ADMIN' })
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .set('Cookie', admin.refreshTokenCookie);

    validateResponse(res, 'S-ADMIN.USERS_LISTED');

    const data = res.body.data.data as { role: string }[];
    const roles = data.map((u) => u.role);
    expect(roles.every((r) => r === 'ADMIN')).toBe(true);
    expect(roles.length).toBeGreaterThanOrEqual(1);
  });

  it('Sorting Logic', async () => {
    await prisma.session.deleteMany();
    await prisma.authenticator.deleteMany();
    await prisma.subscription.deleteMany();
    await prisma.verificationToken.deleteMany();
    await prisma.user.deleteMany();

    const admin = await createTestAccount('ADMIN');

    await prisma.user.create({
      data: {
        email: 'old@user.com',
        hashedPassword: 'pwd',
        createdAt: new Date('2020-01-01'),
      },
    });

    const res = await request(app)
      .get(`${BASE_URL}/admin/users`)
      .query({ sortBy: 'createdAt', sortOrder: 'desc' })
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .set('Cookie', admin.refreshTokenCookie);

    validateResponse(res, 'S-ADMIN.USERS_LISTED');

    const users = res.body.data.data as { createdAt: string }[];
    expect(users.length).toBeGreaterThanOrEqual(2);

    const firstDate = new Date(users[0].createdAt).getTime();
    const lastUser = users.at(-1);

    if (!lastUser) {
      throw new Error('User list unexpectedly empty');
    }

    const lastDate = new Date(lastUser.createdAt).getTime();

    expect(firstDate).toBeGreaterThan(lastDate);
  });

  it('should reject requests with limit exceeding 100', async () => {
    const admin = await createTestAccount('ADMIN');

    const res = await request(app)
      .get(`${BASE_URL}/admin/users`)
      .query({ limit: 150 })
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .set('Cookie', admin.refreshTokenCookie);

    validateResponse(res, 'E-VALIDATION.VALIDATION_ERROR', {
      message: 'Validation error: Limit cannot exceed 100 items per page',
    });
  });

  it('should accept requests with limit at the maximum of 100', async () => {
    const admin = await createTestAccount('ADMIN');

    const res = await request(app)
      .get(`${BASE_URL}/admin/users`)
      .query({ limit: 100 })
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .set('Cookie', admin.refreshTokenCookie);

    validateResponse(res, 'S-ADMIN.USERS_LISTED');
    expect(res.body.data.data.length).toBeLessThanOrEqual(100);
  });
});

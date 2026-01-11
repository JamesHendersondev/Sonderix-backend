import { container } from 'tsyringe';
import { beforeEach, describe, expect, it } from 'vitest';

import prisma from '@/lib/prisma';
import { AuditService } from '@/modules/audit/audit.service';
import { AuditAction } from '@/modules/audit/audit.types';

const auditService = container.resolve(AuditService);

describe('Audit Service Integration', () => {
  beforeEach(async () => {
    await prisma.auditLog.deleteMany();
  });

  it('should persist an audit log entry', async () => {
    const logData = {
      action: AuditAction.AUTH_LOGIN,
      actorId: 'user-123',
      actorIp: '127.0.0.1',
      details: { method: 'password' },
    };

    await auditService.log(logData);

    const log = await prisma.auditLog.findFirst({
      where: { actorId: 'user-123' },
    });

    expect(log).toBeDefined();
    expect(log?.action).toBe(AuditAction.AUTH_LOGIN);
    expect(log?.details).toEqual({ method: 'password' });
  });
});

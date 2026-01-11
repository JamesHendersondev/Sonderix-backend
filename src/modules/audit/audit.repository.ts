import { Prisma } from '@prisma/client';
import { singleton } from 'tsyringe';

import type { CreateAuditLogInput } from '@/modules/audit/audit.types';
import { BaseRepository } from '@/shared/utils/base-repository';

@singleton()
class AuditRepository extends BaseRepository {
  public constructor() {
    super();
  }

  async createLog(data: CreateAuditLogInput) {
    return this.execute('Create Audit Log', async () => {
      return this.prisma.auditLog.create({
        data: {
          action: data.action,
          actorId: data.actorId,
          actorIp: data.actorIp,
          targetId: data.targetId,
          details: (data.details as Prisma.InputJsonValue) ?? Prisma.JsonNull,
          requestId: data.requestId,
        },
      });
    });
  }
}

export { AuditRepository };

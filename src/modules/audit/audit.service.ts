import { inject, injectable } from 'tsyringe';

import { AuditRepository } from '@/modules/audit/audit.repository';
import type { CreateAuditLogInput } from '@/modules/audit/audit.types';
import { BaseService } from '@/shared/utils/base-service';

@injectable()
class AuditService extends BaseService {
  constructor(
    @inject(AuditRepository) private readonly auditRepository: AuditRepository
  ) {
    super();
  }

  async log(data: CreateAuditLogInput): Promise<void> {
    await this.auditRepository.createLog(data);
  }
}

export { AuditService };

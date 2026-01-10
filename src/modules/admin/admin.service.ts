import type { User } from '@prisma/client';
import { inject, injectable } from 'tsyringe';

import type { UpdateUserInput } from '@/modules/admin/admin.dto';
import { AdminRepository } from '@/modules/admin/admin.repository';
import type { QueryOptions } from '@/modules/admin/admin.types';
import { AuditService } from '@/modules/audit/audit.service';
import { AuditAction } from '@/modules/audit/audit.types';
import type { ListUsersResponseDataType } from '@/modules/types/response.type';
import { BaseService } from '@/shared/utils/base-service';

@injectable()
class AdminService extends BaseService {
  constructor(
    @inject(AdminRepository) private readonly adminRepository: AdminRepository,
    @inject(AuditService) private readonly auditService: AuditService
  ) {
    super();
  }

  async listUsers(
    query: QueryOptions = {}
  ): Promise<ListUsersResponseDataType> {
    const normalizedQuery: QueryOptions = { ...query };
    const { users, total, page, limit } =
      await this.adminRepository.fetchUsers(normalizedQuery);

    const totalPages = limit > 0 ? Math.ceil(total / limit) : 0;

    return {
      data: users,
      pagination: {
        totalUsers: total,
        totalPages,
        currentPage: page,
        limit,
      },
    };
  }

  async getUserDetails(userId: string): Promise<User> {
    const user = await this.adminRepository.findUserById(userId);

    if (!user) {
      this.error('E-USER.USER_NOT_FOUND');
    }

    return user;
  }

  async updateUserDetails(
    userId: string,
    updateData: UpdateUserInput['body'],
    adminId: string
  ): Promise<User> {
    const user = await this.adminRepository.findUserById(userId);

    if (!user) {
      this.error('E-USER.USER_NOT_FOUND');
    }

    if (updateData.role === 'MEMBER' && user.role === 'ADMIN') {
      const adminCount = await this.adminRepository.countAdmins();
      if (adminCount <= 1) {
        this.error('E-ADMIN.CANNOT_REMOVE_LAST_ADMIN');
      }
    }

    const updatedUser = await this.adminRepository.updateUser(
      userId,
      updateData
    );

    if (updateData.role && updateData.role !== user.role) {
      await this.auditService.log({
        action: AuditAction.ADMIN_USER_ROLE_UPDATE,
        actorId: adminId,
        targetId: userId,
        details: { oldRole: user.role, newRole: updateData.role },
      });
    }

    return updatedUser;
  }

  async unlockUser(userId: string, adminId: string): Promise<void> {
    const user = await this.adminRepository.findUserById(userId);

    if (!user) {
      this.error('E-USER.USER_NOT_FOUND');
    }

    await this.adminRepository.unlockUser(userId);

    await this.auditService.log({
      action: AuditAction.ADMIN_USER_UNLOCK,
      actorId: adminId,
      targetId: userId,
    });
  }

  async forceVerifyEmail(userId: string): Promise<void> {
    const user = await this.adminRepository.findUserById(userId);

    if (!user) {
      this.error('E-USER.USER_NOT_FOUND');
    }

    await this.adminRepository.verifyUser(userId);
  }

  async deleteUser(userId: string, adminId: string): Promise<void> {
    const user = await this.adminRepository.findUserById(userId);

    if (!user) {
      this.error('E-USER.USER_NOT_FOUND');
    }

    if (user.role === 'ADMIN') {
      const adminCount = await this.adminRepository.countAdmins();
      if (adminCount <= 1) {
        this.error('E-ADMIN.CANNOT_REMOVE_LAST_ADMIN');
      }
    }

    await this.adminRepository.deleteUserCascade(userId);

    await this.auditService.log({
      action: AuditAction.ADMIN_USER_DELETE,
      actorId: adminId,
      targetId: userId,
    });
  }
}

export { AdminService };

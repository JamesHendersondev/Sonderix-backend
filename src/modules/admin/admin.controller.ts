import type { RequestHandler } from 'express';
import { inject, injectable } from 'tsyringe';

import type { UserQueryInput } from '@/modules/admin/admin.dto';
import { AdminService } from '@/modules/admin/admin.service';
import { BaseController } from '@/shared/utils/base-controller';

@injectable()
class AdminController extends BaseController {
  constructor(
    @inject(AdminService) private readonly adminService: AdminService
  ) {
    super();
  }

  public listUsers: RequestHandler = async (req, res, next) => {
    try {
      const query = req.query as unknown as UserQueryInput['query'];
      const response = await this.adminService.listUsers(query);

      this.response(res, 'S-ADMIN.USERS_LISTED', response);
    } catch (error) {
      next(error);
    }
  };
}

export { AdminController };

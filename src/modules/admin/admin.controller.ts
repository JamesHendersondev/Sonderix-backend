import type { RequestHandler } from 'express';

import type { UserQueryInput } from '@/modules/admin/admin.dto';
import { adminService } from '@/modules/admin/admin.service';
import { BaseController } from '@/shared/utils/base-controller';

class AdminController extends BaseController {
  // eslint-disable-next-line @typescript-eslint/no-useless-constructor
  constructor() {
    super();
  }

  public listUsers: RequestHandler = async (req, res, next) => {
    try {
      const query = req.query as unknown as UserQueryInput['query'];
      const response = await adminService.listUsers(query);

      this.response(res, 'S-ADMIN.USERS_LISTED', response);
    } catch (error) {
      next(error);
    }
  };
}

const adminController = new AdminController();

export { adminController };

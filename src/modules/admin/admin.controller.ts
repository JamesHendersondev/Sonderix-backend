import type { RequestHandler } from 'express';
import { inject, injectable } from 'tsyringe';

import type {
  GetUserParamsInput,
  UpdateUserInput,
  UserQueryInput,
} from '@/modules/admin/admin.dto';
import { AdminService } from '@/modules/admin/admin.service';
import type { TypedRequestHandler } from '@/shared/types/express.types';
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

  public getUser: TypedRequestHandler<GetUserParamsInput> = async (
    req,
    res,
    next
  ) => {
    try {
      const { userId } = req.params;
      const user = await this.adminService.getUserDetails(userId);

      this.response(res, 'S-ADMIN.USER_FETCHED', { user });
    } catch (error) {
      next(error);
    }
  };

  public updateUser: TypedRequestHandler<UpdateUserInput> = async (
    req,
    res,
    next
  ) => {
    try {
      const { userId } = req.params;
      const updateData = req.body;
      const adminId = (req.user as { userId: string }).userId;

      const updatedUser = await this.adminService.updateUserDetails(
        userId,
        updateData,
        adminId
      );

      this.response(res, 'S-ADMIN.USER_UPDATED', { user: updatedUser });
    } catch (error) {
      next(error);
    }
  };

  public unlockUser: TypedRequestHandler<GetUserParamsInput> = async (
    req,
    res,
    next
  ) => {
    try {
      const { userId } = req.params;
      const adminId = (req.user as { userId: string }).userId;
      await this.adminService.unlockUser(userId, adminId);

      this.response(res, 'S-ADMIN.USER_UNLOCKED');
    } catch (error) {
      next(error);
    }
  };

  public forceVerifyUser: TypedRequestHandler<GetUserParamsInput> = async (
    req,
    res,
    next
  ) => {
    try {
      const { userId } = req.params;
      await this.adminService.forceVerifyEmail(userId);

      this.response(res, 'S-ADMIN.USER_VERIFIED');
    } catch (error) {
      next(error);
    }
  };

  public deleteUser: TypedRequestHandler<GetUserParamsInput> = async (
    req,
    res,
    next
  ) => {
    try {
      const { userId } = req.params;
      const adminId = (req.user as { userId: string }).userId;
      await this.adminService.deleteUser(userId, adminId);

      this.response(res, 'S-ADMIN.USER_DELETED');
    } catch (error) {
      next(error);
    }
  };
}

export { AdminController };

import type { RequestHandler } from 'express';

import type { UserQueryInput } from '@/modules/admin/admin.dto';
import * as admin from '@/modules/admin/admin.service';
import sendResponse from '@/shared/utils/response.util';

const listUsers: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as UserQueryInput['query'];
    const response = await admin.listUsers(query);

    sendResponse(res, 'S-ADMIN.USERS_LISTED', response);
  } catch (error) {
    next(error);
  }
};

export { listUsers };

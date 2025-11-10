import type { RequestHandler } from 'express';

import type { UserQueryInput } from '@/modules/admin/admin.dto';
import * as admin from '@/modules/admin/admin.service';

const listUsers: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as UserQueryInput['query'];
    const response = await admin.listUsers(query);

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

export { listUsers };

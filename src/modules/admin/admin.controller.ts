import { RequestHandler } from 'express';
import * as admin from '@/modules/admin/admin.service';
import { UserQueryInput } from '@/modules/admin/admin.dto';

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

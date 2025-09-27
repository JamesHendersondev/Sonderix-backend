import { RequestHandler } from 'express';
import * as admin from '@/modules/admin/admin.service';
import { UserQueryInput } from './admin.dto';

const listUsers: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as UserQueryInput['query'];
    const users = await admin.listUsers(query);

    res.status(200).json({
      data: users,
    });
  } catch (error) {
    next(error);
  }
};

export { listUsers };

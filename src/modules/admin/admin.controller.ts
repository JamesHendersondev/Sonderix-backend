import { NextFunction, Request, Response } from 'express';
import * as admin from '@/modules/admin/admin.service';
import { TypedRequestHandler } from '@/shared/types/express.types';
import { UserQueryInput } from './admin.dto';

const listUsers: TypedRequestHandler<UserQueryInput> = async (
  req,
  res,
  next
) => {
  try {
    const users = await admin.listUsers(req.query);

    res.status(200).json({
      data: users,
    });
  } catch (error) {
    next(error);
  }
};

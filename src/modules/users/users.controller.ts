import { NextFunction, Request, Response } from 'express';
import * as usersService from '@/modules/users/users.service';
import { updateUserSchemaType } from './users.dto';
import { TypedRequestHandler } from '@/shared/types/express.types';

const getMe = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.userId;

    const user = await usersService.getUserProfile(userId);

    res.status(200).json({
      message: 'User data retrieved successfully',
      user,
    });
  } catch (err: unknown) {
    next(err);
  }
};

const updateMe: TypedRequestHandler<updateUserSchemaType> = async (
  req,
  res,
  next
) => {
  try {
    const userid = req.user.userId;
    const { name } = req.body;

    const updatedUser = await usersService.updateUserProfile(userid, name);

    res.status(200).json({
      message: 'User name Updated successfully',
      user: updatedUser,
    });
  } catch (err: unknown) {
    next(err);
  }
};

export { getMe, updateMe };

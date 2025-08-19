import registerUser from '@/modules/auth/auth.service';
import { NextFunction, Request, Response } from 'express';
import { User } from '@prisma/client';
import { SanitizedUser } from './auth.types';

const register = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user: SanitizedUser = await registerUser(req.body);
    res
      .status(201)
      .json({ message: 'User registered successfully', data: user });
  } catch (error) {
    next(error);
  }
};

export { register };

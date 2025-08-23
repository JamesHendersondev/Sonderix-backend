import * as authService from '@/modules/auth/auth.service';
import { NextFunction, Request, Response } from 'express';
import { SanitizedUser } from './auth.types';

const register = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user: SanitizedUser = await authService.registerUser(req.body);
    res
      .status(201)
      .json({ message: 'User registered successfully', data: user });
  } catch (error) {
    next(error);
  }
};

const verifyEmail = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { token } = req.query;
    if (!token) {
      return res.status(400).json({ message: 'Token not found' });
    }

    await authService.verifyEmail(token.toString());

    res.status(200).json({ message: 'User verified successfully' });
  } catch (error) {
    next(error);
  }
};

const login = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = req.body;
    const accessToken = await authService.loginUser(email, password);
    res.status(200).json({
      message: 'User Login Successfully',
      accessToken,
    });
  } catch (error) {
    next(error);
  }
};

export { register, verifyEmail, login };

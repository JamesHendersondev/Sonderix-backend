import * as authService from '@/modules/auth/auth.service';
import { SanitizedUser } from '@/modules/auth/auth.types';
import { TypedRequestHandler } from '@/shared/types/express.types';
import {
  RegisterUserInputType,
  VerifyEmailInputType,
  LoginInputType,
  resendEmailInputType,
  verify2faType,
} from '@/modules/auth/auth.dto';

const register: TypedRequestHandler<RegisterUserInputType> = async (
  req,
  res,
  next
) => {
  try {
    const user: SanitizedUser = await authService.registerUser(req.body);
    res
      .status(201)
      .json({ message: 'User registered successfully', data: user });
  } catch (error) {
    next(error);
  }
};

const verifyEmail: TypedRequestHandler<VerifyEmailInputType> = async (
  req,
  res,
  next
) => {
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

const login: TypedRequestHandler<LoginInputType> = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const accessToken = await authService.loginUser(email, password);
    if (accessToken.isTfaRequired) {
      res.status(200).json({
        message: 'Password verified. Please complete the second factor',
        data: {
          tfaRequired: true,
          accessToken,
        },
      });
    } else {
      res.status(200).json({
        message: 'User Login Successfully',
        data: {
          tfaRequired: false,
          accessToken,
        },
      });
    }
  } catch (error) {
    next(error);
  }
};

const verify2fa: TypedRequestHandler<verify2faType> = async (
  req,
  res,
  next
) => {
  try {
    const { challengeToken, tfaCode } = req.body;
    const accessToken = await authService.verifyTfaLogin(
      challengeToken,
      tfaCode
    );
    res.status(200).json({
      message: 'Two-factor authentication successful. Login complete.',
      data: {
        accessToken,
      },
    });
  } catch (error) {
    next(error);
  }
};

const reSendEmailVerify: TypedRequestHandler<resendEmailInputType> = async (
  req,
  res,
  next
) => {
  try {
    const { email } = req.body;
    await authService.resendVerificationEmail(email);
    res.status(200).json({
      message: 'A new verification email has been sent.',
    });
  } catch (error) {
    next(error);
  }
};

export { register, verifyEmail, login, reSendEmailVerify, verify2fa };

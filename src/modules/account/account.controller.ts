import * as accountService from '@/modules/account/account.service';
import { TypedRequestHandler } from '@/shared/types/express.types';
import {
  forgotPasswordInputType,
  PasswordResetInputType,
} from '@/modules/account/account.dto';
import { env } from '@/config/env';

const requestPasswordReset: TypedRequestHandler<
  forgotPasswordInputType
> = async (req, res, next) => {
  try {
    const { email } = req.body;
    await accountService.PasswordResetVerification(email);
    res.status(200).json({
      code: 'PASSWORD_RESET_SENT',
      message:
        'If an account with that email exists, a password reset link has been sent.',
    });
  } catch (error) {
    next(error);
  }
};

const resetPassword: TypedRequestHandler<PasswordResetInputType> = async (
  req,
  res,
  next
) => {
  try {
    const { token, password } = req.body;
    await accountService.resetPassword(token, password);

    res.cookie(env.COOKIE_ACCESS_NAME, '', {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: env.COOKIE_SAMESITE,
      path: env.COOKIE_ACCESS_PATH,
      maxAge: -1,
    });

    res.cookie(env.COOKIE_REFRESH_NAME, '', {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: env.COOKIE_SAMESITE,
      path: env.COOKIE_REFRESH_PATH,
      maxAge: -1,
    });

    res.status(200).json({
      message:
        'Your password has been reset successfully. Please log in again.',
    });
  } catch (error) {
    next(error);
  }
};

export { requestPasswordReset, resetPassword };

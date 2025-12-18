import type {
  forgotPasswordInputType,
  PasswordResetInputType,
} from '@/modules/account/account.dto';
import * as accountService from '@/modules/account/account.service';
import type { TypedRequestHandler } from '@/shared/types/express.types';
import sendResponse from '@/shared/utils/response.util';

const requestPasswordReset: TypedRequestHandler<
  forgotPasswordInputType
> = async (req, res, next) => {
  try {
    const { email } = req.body;
    await accountService.PasswordResetVerification(email, req.id as string);
    sendResponse(res, 'S-ACCOUNT.PASSWORD_RESET_REQUESTED');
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

    sendResponse(res, 'S-ACCOUNT.PASSWORD_RESET_COMPLETED', undefined, {
      delRefreshToken: true,
    });
  } catch (error) {
    next(error);
  }
};

export { requestPasswordReset, resetPassword };

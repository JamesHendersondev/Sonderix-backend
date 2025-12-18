import type {
  forgotPasswordInputType,
  PasswordResetInputType,
} from '@/modules/account/account.dto';
import * as accountService from '@/modules/account/account.service';
import type { TypedRequestHandler } from '@/shared/types/express.types';
import { BaseController } from '@/shared/utils/base-controller';

class AccountController extends BaseController {
  // eslint-disable-next-line @typescript-eslint/no-useless-constructor
  constructor() {
    super();
  }

  public requestPasswordReset: TypedRequestHandler<forgotPasswordInputType> =
    async (req, res, next) => {
      try {
        const { email } = req.body;
        await accountService.PasswordResetVerification(email, req.id as string);
        this.response(res, 'S-ACCOUNT.PASSWORD_RESET_REQUESTED');
      } catch (error) {
        next(error);
      }
    };

  public resetPassword: TypedRequestHandler<PasswordResetInputType> = async (
    req,
    res,
    next
  ) => {
    try {
      const { token, password } = req.body;
      await accountService.resetPassword(token, password);

      this.response(res, 'S-ACCOUNT.PASSWORD_RESET_COMPLETED', undefined, {
        delRefreshToken: true,
      });
    } catch (error) {
      next(error);
    }
  };
}

const accountController = new AccountController();

export { accountController };

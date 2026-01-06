import { inject, injectable } from 'tsyringe';

import type {
  forgotPasswordInputType,
  PasswordResetInputType,
} from '@/modules/account/account.dto';
import { AccountService } from '@/modules/account/account.service';
import type { TypedRequestHandler } from '@/shared/types/express.types';
import { BaseController } from '@/shared/utils/base-controller';

@injectable()
class AccountController extends BaseController {
  constructor(
    @inject(AccountService) private readonly accountService: AccountService
  ) {
    super();
  }

  public requestPasswordReset: TypedRequestHandler<forgotPasswordInputType> =
    async (req, res, next) => {
      try {
        const { email } = req.body;
        await this.accountService.passwordResetVerification(
          email,
          req.id as string
        );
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
      const authHeader = req.get('Authorization');
      const { token, password } = req.body;
      await this.accountService.resetPassword(token, password, authHeader);

      this.response(res, 'S-ACCOUNT.PASSWORD_RESET_COMPLETED', undefined, {
        delRefreshToken: true,
      });
    } catch (error) {
      next(error);
    }
  };
}

export { AccountController };

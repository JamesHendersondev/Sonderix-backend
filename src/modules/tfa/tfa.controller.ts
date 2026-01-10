import { inject, injectable } from 'tsyringe';

import type {
  disableTfaSchemaType,
  enableTfaSchemaType,
} from '@/modules/tfa/tfa.dto';
import { TfaService } from '@/modules/tfa/tfa.service';
import type { TypedRequestHandler } from '@/shared/types/express.types';
import { BaseController } from '@/shared/utils/base-controller';

@injectable()
class TfaController extends BaseController {
  constructor(@inject(TfaService) private readonly tfaService: TfaService) {
    super();
  }

  public initiateTfaSetup: TypedRequestHandler<enableTfaSchemaType> = async (
    req,
    res,
    next
  ) => {
    try {
      const userid = req.user.userId;

      const response = await this.tfaService.initiateTfaSetup(userid);

      this.response(res, 'S-TFA.SETUP_INITIATED', {
        qrCodeURL: response.qrCodeURL,
        manualEntryCode: response.manualEntryCode,
      });
    } catch (error) {
      next(error);
    }
  };

  public enableTfa: TypedRequestHandler<enableTfaSchemaType> = async (
    req,
    res,
    next
  ) => {
    try {
      const userid = req.user.userId;
      const { token } = req.body;

      const recoveryCodes = await this.tfaService.enableTfa(userid, token);

      this.response(res, 'S-TFA.SETUP_COMPLETED', {
        recoveryCodes: recoveryCodes.recoveryCodes,
      });
    } catch (error) {
      next(error);
    }
  };

  public disableTfa: TypedRequestHandler<disableTfaSchemaType> = async (
    req,
    res,
    next
  ) => {
    try {
      const userId = req.user.userId;
      const { password } = req.body;

      await this.tfaService.disableTfa(userId, password);

      this.response(res, 'S-TFA.DISABLED');
    } catch (error) {
      next(error);
    }
  };
}

export { TfaController };

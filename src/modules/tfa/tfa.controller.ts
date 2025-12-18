import type { enableTfaSchemaType } from '@/modules/tfa/tfa.dto';
import { tfaService } from '@/modules/tfa/tfa.service';
import type { TypedRequestHandler } from '@/shared/types/express.types';
import { BaseController } from '@/shared/utils/base-controller';

class TfaController extends BaseController {
  // eslint-disable-next-line @typescript-eslint/no-useless-constructor
  constructor() {
    super();
  }

  public initiateTfaSetup: TypedRequestHandler<enableTfaSchemaType> = async (
    req,
    res,
    next
  ) => {
    try {
      const userid = req.user.userId;

      const response = await tfaService.initiateTfaSetup(userid);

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

      const recoveryCodes = await tfaService.enableTfa(userid, token);

      this.response(res, 'S-TFA.SETUP_COMPLETED', {
        recoveryCodes: recoveryCodes.recoveryCodes,
      });
    } catch (error) {
      next(error);
    }
  };
}

const tfaController = new TfaController();

export { tfaController };

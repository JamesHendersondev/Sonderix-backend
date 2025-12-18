import type { enableTfaSchemaType } from '@/modules/tfa/tfa.dto';
import { tfaService } from '@/modules/tfa/tfa.service';
import type { TypedRequestHandler } from '@/shared/types/express.types';
import sendResponse from '@/shared/utils/response.util';

const initiateTfaSetup: TypedRequestHandler<enableTfaSchemaType> = async (
  req,
  res,
  next
) => {
  try {
    const userid = req.user.userId;

    const response = await tfaService.initiateTfaSetup(userid);

    sendResponse(res, 'S-TFA.SETUP_INITIATED', {
      qrCodeURL: response.qrCodeURL,
      manualEntryCode: response.manualEntryCode,
    });
  } catch (error) {
    next(error);
  }
};

const enableTfa: TypedRequestHandler<enableTfaSchemaType> = async (
  req,
  res,
  next
) => {
  try {
    const userid = req.user.userId;
    const { token } = req.body;

    const recoveryCodes = await tfaService.enableTfa(userid, token);

    sendResponse(res, 'S-TFA.SETUP_COMPLETED', {
      recoveryCodes: recoveryCodes.recoveryCodes,
    });
  } catch (error) {
    next(error);
  }
};

export { enableTfa, initiateTfaSetup };

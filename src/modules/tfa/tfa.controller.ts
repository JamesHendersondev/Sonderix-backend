import type { enableTfaSchemaType } from '@/modules/tfa/tfa.dto';
import * as service from '@/modules/tfa/tfa.service';
import type { TypedRequestHandler } from '@/shared/types/express.types';

const initiateTfaSetup: TypedRequestHandler<enableTfaSchemaType> = async (
  req,
  res,
  next
) => {
  try {
    const userid = req.user.userId;

    const response = await service.initiateTfaSetup(userid);

    res.status(200).json({
      message:
        'Two-factor authentication setup initiated. Please scan the QR code and verify.',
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

    const recoveryCodes = await service.enableTfa(userid, token);

    res.status(200).json({
      message: 'Two-factor authentication has been enabled successfully',
      recoveryCodes: recoveryCodes.recoveryCodes,
    });
  } catch (error) {
    next(error);
  }
};

export { enableTfa, initiateTfaSetup };

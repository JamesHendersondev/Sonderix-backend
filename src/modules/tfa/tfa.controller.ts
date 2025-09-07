import { TypedRequestHandler } from '@/shared/types/express.types';
import { enableTfaSchemaType } from './tfa.dto';
import * as service from './tfa.service';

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
      recoveryCodes: response.recoveryCodes,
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

    await service.enableTfa(userid, token);

    res.status(200).json({
      message: 'Two-factor authentication has been enabled successfully',
    });
  } catch (error) {
    next(error);
  }
};

export { initiateTfaSetup, enableTfa };

import type { Prisma } from '@prisma/client';

import type { FindFullUserType } from '@/modules/users/users.repository';
import { userRepository } from '@/modules/users/users.repository';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';

type UserRepository = typeof userRepository;

class UserGuardService {
  private readonly userRepository: UserRepository;

  constructor(userRepository: UserRepository) {
    this.userRepository = userRepository;
  }

  async requireUser(data: FindFullUserType): Promise<
    Prisma.UserGetPayload<{
      include: {
        subscription: true;
        authenticator: true;
        sessions: true;
        verificationToken: true;
      };
    }>
  > {
    const user = await this.userRepository.findFullUser(data);

    if (!user) {
      throw new AppError({
        message: ErrorCodes.USER.USER_NOT_FOUND.message,
        statusCode: ErrorCodes.USER.USER_NOT_FOUND.statusCode,
        isOperational: true,
        code: ErrorCodes.USER.USER_NOT_FOUND.code,
      });
    }

    return user;
  }
}

export const userGuardService = new UserGuardService(userRepository);

import { userRepository } from '@/modules/users/users.repository';
import ErrorCodes from '@/shared/constants/error-codes';
import AppError from '@/shared/utils/api-error';
import { Prisma } from '@prisma/client';

type UserRepository = typeof userRepository;

class UserGuardService {
  private readonly userRepository: UserRepository;

  constructor(userRepository: UserRepository) {
    this.userRepository = userRepository;
  }

  async requireUser(userId: string): Promise<
    Prisma.UserGetPayload<{
      include: { subscription: true };
    }>
  > {
    const user = await this.userRepository.findById(userId);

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

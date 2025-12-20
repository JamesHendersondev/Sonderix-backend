import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';

import { userRepository, userService } from '@/dependencies';

vi.mock('@/modules/users/users.repository', () => ({
  userRepository: { updateUser: vi.fn() },
}));

const updateUserMock = userRepository.updateUser as unknown as Mock;

const updatedUserData = { id: 'user-123', name: 'Test User' };

describe('User Repository Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should call the repository with the correct arguments and return the updated user', async () => {
    updateUserMock.mockResolvedValue(updatedUserData);

    const result = await userService.updateUserProfile(
      updatedUserData.id,
      updatedUserData.name
    );

    expect(updateUserMock).toHaveBeenCalledTimes(1);
    expect(updateUserMock).toHaveBeenCalledWith(updatedUserData.id, {
      name: updatedUserData.name,
    });
    expect(result).toEqual(updatedUserData);
  });

  it('should bubble up repository errors', async () => {
    const userId = 'user-123';
    const name = 'Test User';

    updateUserMock.mockRejectedValue(new Error('db down'));

    await expect(userService.updateUserProfile(userId, name)).rejects.toThrow(
      'db down'
    );

    expect(updateUserMock).toHaveBeenCalledTimes(1);
    expect(updateUserMock).toHaveBeenCalledWith(userId, { name });
  });
});

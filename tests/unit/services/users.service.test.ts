import { container } from 'tsyringe';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { UserService } from '@/modules/users/users.service';

const userService = container.resolve(UserService);

const mockUpdateUser = vi.hoisted(() => vi.fn());

vi.mock('@/modules/users/users.repository', () => ({
  UserRepository: vi.fn().mockImplementation(() => ({
    updateUser: mockUpdateUser,
  })),
}));

const updatedUserData = { id: 'user-123', name: 'Test User' };

describe('User Repository Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should call the repository with the correct arguments and return the updated user', async () => {
    mockUpdateUser.mockResolvedValue(updatedUserData);

    const result = await userService.updateUserProfile(
      updatedUserData.id,
      updatedUserData.name
    );

    expect(mockUpdateUser).toHaveBeenCalledTimes(1);
    expect(mockUpdateUser).toHaveBeenCalledWith(updatedUserData.id, {
      name: updatedUserData.name,
    });
    expect(result).toEqual(updatedUserData);
  });

  it('should bubble up repository errors', async () => {
    const userId = 'user-123';
    const name = 'Test User';

    mockUpdateUser.mockRejectedValue(new Error('db down'));

    await expect(userService.updateUserProfile(userId, name)).rejects.toThrow(
      'db down'
    );

    expect(mockUpdateUser).toHaveBeenCalledTimes(1);
    expect(mockUpdateUser).toHaveBeenCalledWith(userId, { name });
  });
});

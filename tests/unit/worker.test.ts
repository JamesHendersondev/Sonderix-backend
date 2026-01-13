import type { Job } from 'bullmq';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { sendMailWithFallback } from '@/lib/mailer';
import type { EmailJobData } from '@/worker';
import { emailProcessor } from '@/worker';

vi.mock('bullmq', () => ({
  Worker: vi.fn().mockImplementation(() => ({
    on: vi.fn(),
    close: vi.fn(),
  })),
}));

vi.mock('@/lib/mailer', () => ({
  sendMailWithFallback: vi.fn().mockResolvedValue({ messageId: 'test-id' }),
}));

vi.mock('@/lib/logger', () => ({
  logger: {
    info: vi.fn(),
    error: vi.fn(),
    warn: vi.fn(),
    child: () => ({
      info: vi.fn(),
      error: vi.fn(),
      warn: vi.fn(),
    }),
  },
}));

vi.mock('@/lib/email-template', () => ({
  renderEmailTemplate: vi.fn().mockResolvedValue('<html>Mock Email</html>'),
}));

describe('Worker Unit Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should compose and send a verification email', async () => {
    const mockJob = {
      id: '1',
      name: 'send-verification-email',
      data: {
        email: 'test@example.com',
        name: 'Test User',
        token: 'abc-123',
      },
    } as Job<EmailJobData>;

    await emailProcessor(mockJob);

    expect(sendMailWithFallback).toHaveBeenCalledTimes(1);
    expect(sendMailWithFallback).toHaveBeenCalledWith(
      expect.objectContaining({
        to: '"Test User" <test@example.com>',
        subject: 'Verify Your Email Address',
        html: '<html>Mock Email</html>',
      })
    );
  });

  it('should handle unknown job types gracefully', async () => {
    const mockJob = {
      id: '2',
      name: 'unknown-job',
      data: { email: 'test@test.com', token: 'test' },
    } as Job<EmailJobData>;

    await emailProcessor(mockJob);

    expect(sendMailWithFallback).not.toHaveBeenCalled();
  });
});

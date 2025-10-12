import { Worker, Job } from 'bullmq';
import type { SendMailOptions } from 'nodemailer';
import nodemailer from 'nodemailer';
import redis from '@/lib/redis';
import transporter from '@/lib/mailer';
import { logger } from '@/lib/logger';
import { env } from '@/config/env';
import { FRONTEND_ROUTES } from '@/config/frontend-urls';
import { renderEmailTemplate } from '@/lib/email-template';
import pingDb from './utils/pingDB';

type EmailJobData = {
  email: string;
  name?: string;
  token: string;
};

const QUEUE_NAME = 'emailQueue';
const SUPPORT_EMAIL = env.SMTP_FROM || 'support@sonderix.com';

(async () => await pingDb())();

const buildVerificationEmail = async ({
  email,
  name,
  token,
}: EmailJobData): Promise<SendMailOptions> => {
  const verificationLink = FRONTEND_ROUTES.verifyEmail(token);
  const recipientName = name ?? 'User';

  return {
    from: env.SMTP_FROM as string,
    to: `"${recipientName}" <${email}>`,
    subject: 'Verify Your Email Address',
    text: `Hello ${recipientName}, please verify your email address by visiting ${verificationLink}.`,
    html: await renderEmailTemplate('verification-email', {
      name: recipientName,
      email,
      verificationLink,
      supportEmail: SUPPORT_EMAIL,
      currentYear: new Date().getFullYear().toString(),
    }),
  };
};

const buildPasswordResetEmail = async ({
  email,
  name,
  token,
}: EmailJobData): Promise<SendMailOptions> => {
  const resetLink = FRONTEND_ROUTES.resetPassword(token);
  const recipientName = name ?? 'User';

  return {
    from: env.SMTP_FROM as string,
    to: `"${recipientName}" <${email}>`,
    subject: 'Reset Your Password',
    text: `Hello ${recipientName}, reset your password by visiting ${resetLink}. If you did not request this change, you can ignore this email.`,
    html: await renderEmailTemplate('password-reset-email', {
      name: recipientName,
      resetLink,
      supportEmail: SUPPORT_EMAIL,
      currentYear: new Date().getFullYear().toString(),
    }),
  };
};

const composeMail = async (
  job: Job<EmailJobData>
): Promise<SendMailOptions | null> => {
  switch (job.name) {
    case 'send-verification-email':
      return buildVerificationEmail(job.data);
    case 'send-password-reset-email':
      return buildPasswordResetEmail(job.data);
    default:
      return null;
  }
};

const worker = new Worker<EmailJobData>(
  QUEUE_NAME,
  async (job) => {
    try {
      const mailOptions = await composeMail(job);

      if (!mailOptions) {
        logger.warn(`No handler for job: ${job.name}`);
        return;
      }

      const info = await transporter.sendMail(mailOptions);
      logger.info(`Email sent: ${info.messageId}`);

      const previewUrl = nodemailer.getTestMessageUrl(info);
      if (previewUrl) {
        logger.info(`Preview URL: ${previewUrl}`);
      }
    } catch (err) {
      logger.error(
        `Error processing job ${job.id} (${job.name}): ${(err as Error).message}`
      );
      throw err;
    }
  },
  {
    connection: redis,
  }
);

worker.on('completed', (job) => {
  logger.info(`Job ${job.id} has completed!`);
});

worker.on('failed', (job, err) => {
  logger.error(
    `Job ${job?.id ?? 'unknown'} has failed: ${(err as Error).message}`
  );
});

export default worker;

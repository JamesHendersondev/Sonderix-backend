import type { Job } from 'bullmq';
import { Worker } from 'bullmq';
import type { SendMailOptions } from 'nodemailer';
import nodemailer from 'nodemailer';

import { env } from '@/config/env';
import { FRONTEND_ROUTES } from '@/config/frontend-urls';
import { renderEmailTemplate } from '@/lib/email-template';
import { logger } from '@/lib/logger';
import { sendMailWithFallback } from '@/lib/mailer';
import redis from '@/lib/redis';

export type EmailJobData = {
  email: string;
  name?: string;
  token: string;
  _meta?: {
    requestId?: string;
  };
};

const QUEUE_NAME = 'emailQueue';
const SUPPORT_EMAIL = env.SMTP_FROM || 'support@sonderix.com';

const buildVerificationEmail = async ({
  email,
  name,
  token,
}: EmailJobData): Promise<SendMailOptions> => {
  const verificationLink = FRONTEND_ROUTES.verifyEmail(token);
  const recipientName = name ?? 'User';

  return {
    from: env.SMTP_FROM,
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
    from: env.SMTP_FROM,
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

const buildAdaptiveVerificationEmail = async ({
  email,
  name,
  token,
}: EmailJobData): Promise<SendMailOptions> => {
  const verificationLink = FRONTEND_ROUTES.verifyEmail(token);
  const recipientName = name ?? 'User';

  return {
    from: env.SMTP_FROM,
    to: `"${recipientName}" <${email}>`,
    subject: 'Verify Your Login',
    text: `Hello ${recipientName}, we detected a login from a new location. Please verify your identity using this code: ${token}. This code expires in 15 minutes.`,
    html: await renderEmailTemplate('adaptive-email-verification', {
      name: recipientName,
      email,
      token,
      verificationLink,
      expiryTime: '15 minutes',
      supportEmail: SUPPORT_EMAIL,
      currentYear: new Date().getFullYear().toString(),
    }),
  };
};

const buildMagicLinkEmail = async ({
  email,
  token,
}: EmailJobData): Promise<SendMailOptions> => {
  const magicLink = `${env.FRONTEND_URL}/auth/magic-login?token=${token}`;

  return {
    from: env.SMTP_FROM,
    to: email,
    subject: 'Log in to Sonderix',
    text: `Click here to log in: ${magicLink}`,
    html: await renderEmailTemplate('magic-link-email', {
      magicLink,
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
    case 'Adaptive-Email-Verification':
      return buildAdaptiveVerificationEmail(job.data);
    case 'send-magic-link':
      return buildMagicLinkEmail(job.data);
    default:
      return null;
  }
};

export const emailProcessor = async (job: Job<EmailJobData>) => {
  const jobLogger = logger.child({
    requestId: job.data._meta?.requestId,
    jobId: job.id,
    jobName: job.name,
  });

  try {
    jobLogger.info('Processing job...');

    const mailOptions = await composeMail(job);

    if (!mailOptions) {
      jobLogger.warn(`No handler for job: ${job.name}`);
      return;
    }

    const info = await sendMailWithFallback(mailOptions);
    jobLogger.info(`Email sent: ${info.messageId}`);

    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      jobLogger.info(`Preview URL: ${previewUrl}`);
    }
  } catch (err) {
    jobLogger.error(
      `Error processing job ${job.id} (${job.name}): ${(err as Error).message}`
    );
    throw err;
  }
};

const worker = new Worker<EmailJobData>(QUEUE_NAME, emailProcessor, {
  connection: {
    ...redis.options,
    maxRetriesPerRequest: null,
  },
});

worker.on('completed', (job) => {
  logger.info(`Job ${job.id} has completed!`);
});

worker.on('failed', (job, err) => {
  logger.error(`Job ${job?.id ?? 'unknown'} has failed: ${err.message}`);
});

export default worker;

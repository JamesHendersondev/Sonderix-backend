import nodemailer from 'nodemailer';

import { env } from '@/config/env';

import { logger } from './logger';

const createTransporter = (
  host: string | undefined,
  port: number | undefined,
  user: string | undefined,
  pass: string | undefined
) => {
  if (!host || !port || !user || !pass) {
    return null;
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: {
      user,
      pass,
    },
  });
};

const primaryTransporter = createTransporter(
  env.SMTP_HOST,
  env.SMTP_PORT || 587,
  env.SMTP_USER,
  env.SMTP_PASS
);

const fallbackTransporter = createTransporter(
  env.SMTP_FALLBACK_HOST,
  env.SMTP_FALLBACK_PORT || 587,
  env.SMTP_FALLBACK_USER,
  env.SMTP_FALLBACK_PASS
);

const sendMailWithFallback = async (
  mailOptions: nodemailer.SendMailOptions
) => {
  try {
    if (!primaryTransporter) {
      throw new Error('Primary SMTP transporter is not configured.');
    }

    return await primaryTransporter.sendMail(mailOptions);
  } catch (error) {
    console.error('Primary SMTP server failed.', error);

    if (!fallbackTransporter) {
      throw new Error(
        'Primary SMTP server failed, and fallback SMTP transporter is not configured.'
      );
    }

    logger.warn('Attempting to send email using fallback SMTP server...');
    return await fallbackTransporter.sendMail(mailOptions);
  }
};

export { sendMailWithFallback };

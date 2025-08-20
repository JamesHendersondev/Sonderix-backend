import { Worker, Job } from 'bullmq';
import redis from '@/lib/redis';
import transporter from '@/lib/mailer';
import { logger } from '@/lib/logger';
import nodemailer from 'nodemailer';

type EmailJobData = {
  email: string;
  name: string;
};

const worker = new Worker(
  'emailQueue',
  async (job: Job<EmailJobData>) => {
    try {
      switch (job.name) {
        case 'send-verification-email': {
          const { email, name } = job.data;
          const mailOptions = {
            from: process.env.SMTP_FROM as string,
            to: `"${name ?? 'User'}" <${email}>`,
            subject: 'Verify Your Email',
            text: `Hello ${name ?? 'User'}, please verify your email.`,
            html: `
    <html>
      <body>
        <p>Hello ${name ?? 'User'}, please verify your email.</p>
      </body>
    </html>
  `,
          };

          const info = await transporter.sendMail(mailOptions);
          logger.info(`Email sent: ${info.messageId}`);
          const previewUrl = nodemailer.getTestMessageUrl(info);
          if (previewUrl) logger.info(`Preview URL: ${previewUrl}`);
          break;
        }
        default:
          logger.warn(`No handler for job: ${job.name}`);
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

import { Worker, Job } from 'bullmq';
import redis from '@/lib/redis';
import transporter from '@/lib/mailer';
import { logger } from '@/lib/logger';
import nodemailer from 'nodemailer';
import { env } from '@/config/env';
import { FRONTEND_ROUTES } from '@/config/frontend-urls';
import pingDb from './utils/pingDB';

type EmailJobData = {
  email: string;
  name?: string;
  token: string;
};

(async () => await pingDb())();

const worker = new Worker(
  'emailQueue',
  async (job: Job<EmailJobData>) => {
    try {
      switch (job.name) {
        case 'send-verification-email': {
          const { email, name, token } = job.data;
          const verificationLink = FRONTEND_ROUTES.verifyEmail(token);

          const mailOptions = {
            from: env.SMTP_FROM as string,
            to: `"${name ?? 'User'}" <${email}>`,
            subject: 'Verify Your Email Address',
            text: `Hello ${name ?? 'User'}, please verify your email address by clicking the verification link.`,
            html: `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Email Verification</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
            line-height: 1.6;
            color: #333333;
            background-color: #f8fafc;
            margin: 0;
            padding: 20px;
        }
        
        .email-container {
            max-width: 600px;
            margin: 0 auto;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            border-radius: 20px;
            overflow: hidden;
            box-shadow: 0 20px 40px rgba(0, 0, 0, 0.1);
        }
        
        .header {
            background: rgba(255, 255, 255, 0.1);
            backdrop-filter: blur(10px);
            padding: 30px;
            text-align: center;
            border-bottom: 1px solid rgba(255, 255, 255, 0.2);
        }
        
        .logo {
            width: 60px;
            height: 60px;
            background: rgba(255, 255, 255, 0.2);
            border-radius: 50%;
            margin: 0 auto 20px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 24px;
            color: white;
            font-weight: bold;
        }
        
        .header h1 {
            color: white;
            font-size: 28px;
            font-weight: 700;
            margin-bottom: 8px;
        }
        
        .header p {
            color: rgba(255, 255, 255, 0.9);
            font-size: 16px;
            margin: 0;
        }
        
        .content {
            background: white;
            padding: 40px 30px;
        }
        
        .greeting {
            font-size: 20px;
            color: #2d3748;
            margin-bottom: 20px;
            font-weight: 600;
        }
        
        .message {
            font-size: 16px;
            color: #4a5568;
            line-height: 1.7;
            margin-bottom: 30px;
        }
        
        .verify-button {
            display: inline-block;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            text-decoration: none;
            padding: 15px 35px;
            border-radius: 50px;
            font-weight: 600;
            font-size: 16px;
            text-align: center;
            transition: all 0.3s ease;
            box-shadow: 0 8px 25px rgba(102, 126, 234, 0.3);
            margin: 10px 0;
        }
        
        .verify-button:hover {
            transform: translateY(-2px);
            box-shadow: 0 12px 35px rgba(102, 126, 234, 0.4);
        }
        
        .button-container {
            text-align: center;
            margin: 30px 0;
        }
        
        .security-note {
            background: #f7fafc;
            border-left: 4px solid #4299e1;
            padding: 15px 20px;
            margin: 25px 0;
            border-radius: 0 8px 8px 0;
        }
        
        .security-note p {
            margin: 0;
            font-size: 14px;
            color: #2d3748;
        }
        
        .footer {
            background: #f8fafc;
            padding: 25px 30px;
            text-align: center;
            border-top: 1px solid #e2e8f0;
        }
        
        .footer p {
            margin: 5px 0;
            font-size: 14px;
            color: #718096;
        }
        
        .footer a {
            color: #667eea;
            text-decoration: none;
        }
        
        .divider {
            height: 1px;
            background: linear-gradient(90deg, transparent, #e2e8f0, transparent);
            margin: 20px 0;
        }
        
        /* Responsive Design */
        @media (max-width: 600px) {
            body {
                padding: 10px;
            }
            
            .email-container {
                border-radius: 15px;
            }
            
            .header, .content {
                padding: 25px 20px;
            }
            
            .header h1 {
                font-size: 24px;
            }
            
            .greeting {
                font-size: 18px;
            }
            
            .verify-button {
                padding: 12px 25px;
                font-size: 15px;
            }
        }
    </style>
</head>
<body>
    <div class="email-container">
        <div class="header">
            <div class="logo">✓</div>
            <h1>Email Verification</h1>
            <p>Secure your account in one click</p>
        </div>
        
        <div class="content">
            <div class="greeting">Hello ${name ?? 'User'} 👋</div>
            
            <div class="message">
                Thank you for creating an account with us! To complete your registration and secure your account, please verify your email address by clicking the button below.
            </div>
            
            <div class="button-container">
                <a href="${verificationLink || '#'}" class="verify-button">
                    Verify Email Address
                </a>
            </div>
            
            <div class="security-note">
                <p><strong>Security Note:</strong> This verification link will expire in 24 hours for your security. If you didn't create an account, please ignore this email.</p>
            </div>
            
            <div class="divider"></div>
            
            <p style="font-size: 14px; color: #718096; margin: 0;">
                If the button above doesn't work, copy and paste this link into your browser:<br>
                <a href="${verificationLink || '#'}" style="color: #667eea; word-break: break-all;">${verificationLink || 'verification-link-here'}</a>
            </p>
        </div>
        
        <div class="footer">
            <p><strong>Sonderix</strong></p>
            <p>Questions? Contact us at <a href="mailto:support@Sonderix.com">support@Sonderix.com</a></p>
            <p style="margin-top: 15px; font-size: 12px;">
                © ${new Date().getFullYear()} Your Company Name. All rights reserved.
            </p>
        </div>
    </div>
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

        case 'send-password-reset-email': {
          const { email, name, token } = job.data;
          const resetLink = FRONTEND_ROUTES.resetPassword(token);

          const mailOptions = {
            from: env.SMTP_FROM as string,
            to: `"${name ?? 'User'}" <${email}>`,
            subject: 'Reset Your Password',
            text: `Hello ${name ?? 'User'}, you requested to reset your password. Please click the password reset link to create a new password.`,
            html: `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Password Reset</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
            line-height: 1.6;
            color: #333333;
            background-color: #f8fafc;
            margin: 0;
            padding: 20px;
        }
        
        .email-container {
            max-width: 600px;
            margin: 0 auto;
            background: linear-gradient(135deg, #e53e3e 0%, #c53030 100%);
            border-radius: 20px;
            overflow: hidden;
            box-shadow: 0 20px 40px rgba(0, 0, 0, 0.1);
        }
        
        .header {
            background: rgba(255, 255, 255, 0.1);
            backdrop-filter: blur(10px);
            padding: 30px;
            text-align: center;
            border-bottom: 1px solid rgba(255, 255, 255, 0.2);
        }
        
        .logo {
            width: 60px;
            height: 60px;
            background: rgba(255, 255, 255, 0.2);
            border-radius: 50%;
            margin: 0 auto 20px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 24px;
            color: white;
            font-weight: bold;
        }
        
        .header h1 {
            color: white;
            font-size: 28px;
            font-weight: 700;
            margin-bottom: 8px;
        }
        
        .header p {
            color: rgba(255, 255, 255, 0.9);
            font-size: 16px;
            margin: 0;
        }
        
        .content {
            background: white;
            padding: 40px 30px;
        }
        
        .greeting {
            font-size: 20px;
            color: #2d3748;
            margin-bottom: 20px;
            font-weight: 600;
        }
        
        .message {
            font-size: 16px;
            color: #4a5568;
            line-height: 1.7;
            margin-bottom: 30px;
        }
        
        .reset-button {
            display: inline-block;
            background: linear-gradient(135deg, #e53e3e 0%, #c53030 100%);
            color: white;
            text-decoration: none;
            padding: 15px 35px;
            border-radius: 50px;
            font-weight: 600;
            font-size: 16px;
            text-align: center;
            transition: all 0.3s ease;
            box-shadow: 0 8px 25px rgba(229, 62, 62, 0.3);
            margin: 10px 0;
        }
        
        .reset-button:hover {
            transform: translateY(-2px);
            box-shadow: 0 12px 35px rgba(229, 62, 62, 0.4);
        }
        
        .button-container {
            text-align: center;
            margin: 30px 0;
        }
        
        .security-note {
            background: #fff5f5;
            border-left: 4px solid #e53e3e;
            padding: 15px 20px;
            margin: 25px 0;
            border-radius: 0 8px 8px 0;
        }
        
        .security-note p {
            margin: 0;
            font-size: 14px;
            color: #2d3748;
        }
        
        .warning-box {
            background: #fffbeb;
            border: 1px solid #fbbf24;
            border-radius: 8px;
            padding: 15px 20px;
            margin: 20px 0;
        }
        
        .warning-box p {
            margin: 0;
            font-size: 14px;
            color: #92400e;
        }
        
        .footer {
            background: #f8fafc;
            padding: 25px 30px;
            text-align: center;
            border-top: 1px solid #e2e8f0;
        }
        
        .footer p {
            margin: 5px 0;
            font-size: 14px;
            color: #718096;
        }
        
        .footer a {
            color: #e53e3e;
            text-decoration: none;
        }
        
        .divider {
            height: 1px;
            background: linear-gradient(90deg, transparent, #e2e8f0, transparent);
            margin: 20px 0;
        }
        
        /* Responsive Design */
        @media (max-width: 600px) {
            body {
                padding: 10px;
            }
            
            .email-container {
                border-radius: 15px;
            }
            
            .header, .content {
                padding: 25px 20px;
            }
            
            .header h1 {
                font-size: 24px;
            }
            
            .greeting {
                font-size: 18px;
            }
            
            .reset-button {
                padding: 12px 25px;
                font-size: 15px;
            }
        }
    </style>
</head>
<body>
    <div class="email-container">
        <div class="header">
            <div class="logo">🔐</div>
            <h1>Password Reset</h1>
            <p>Secure password reset request</p>
        </div>
        
        <div class="content">
            <div class="greeting">Hello ${name ?? 'User'} 👋</div>
            
            <div class="message">
                We received a request to reset the password for your account. If you made this request, click the button below to create a new password. If you didn't request this, you can safely ignore this email.
            </div>
            
            <div class="button-container">
                <a href="${resetLink || '#'}" class="reset-button">
                    Reset My Password
                </a>
            </div>
            
            <div class="security-note">
                <p><strong>Security Note:</strong> This password reset link will expire in 1 hour for your security. The link can only be used once.</p>
            </div>
            
            <div class="warning-box">
                <p><strong>⚠️ Important:</strong> If you didn't request this password reset, please contact our support team immediately at support@Sonderix.com</p>
            </div>
            
            <div class="divider"></div>
            
            <p style="font-size: 14px; color: #718096; margin: 0;">
                If the button above doesn't work, copy and paste this link into your browser:<br>
                <a href="${resetLink || '#'}" style="color: #e53e3e; word-break: break-all;">${resetLink || 'password-reset-link-here'}</a>
            </p>
            
            <p style="font-size: 14px; color: #718096; margin-top: 20px;">
                For your security, never share this reset link with anyone. If you continue to have trouble, contact our support team.
            </p>
        </div>
        
        <div class="footer">
            <p><strong>Sonderix</strong></p>
            <p>Questions? Contact us at <a href="mailto:support@Sonderix.com">support@Sonderix.com</a></p>
            <p style="margin-top: 15px; font-size: 12px;">
                © ${new Date().getFullYear()} Your Company Name. All rights reserved.
            </p>
        </div>
    </div>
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

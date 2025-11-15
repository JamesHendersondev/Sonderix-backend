import type { Response } from 'express';

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const sendSuccess = (res: Response, data: unknown, statusCode = 200) => {
  res.status(statusCode).json({ status: 'success', data });
};

// UNDER DEVELOPMENT

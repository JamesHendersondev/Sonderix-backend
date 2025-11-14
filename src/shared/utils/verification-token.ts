import crypto from 'crypto';

const generateToken = (length = 32): string => {
  const buffer = crypto.randomBytes(length);
  return buffer
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
};

const hashToken = (token: string): string => {
  return crypto.createHash('sha256').update(token).digest('hex');
};

export { generateToken, hashToken };

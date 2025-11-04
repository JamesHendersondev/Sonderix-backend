import prisma from '@/lib/prisma';
import redis from '@/lib/redis';
import { Session } from '@prisma/client';

const findSessionById = async (sessionId: string): Promise<Session | null> => {
  const key = `session:${sessionId}`;

  const cache = await redis.get(key);

  if (cache) {
    const session: Session = JSON.parse(cache);
    return session;
  } else {
    const session = await prisma.session.findUnique({
      where: { id: sessionId },
    });
    if (session) {
      await redis.set(key, JSON.stringify(session), 'EX', 3600);
      return session;
    } else {
      return null;
    }
  }
};

const clearSessionCache = async (sessionId: string): Promise<void> => {
  const key = `session:${sessionId}`;
  await redis.del(key);
};

export { clearSessionCache, findSessionById };

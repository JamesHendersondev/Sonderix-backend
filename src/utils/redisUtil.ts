import redis from '@/lib/redis';

const clearCache = async () => {
  const keys = await redis.keys('session:*');
  if (keys.length > 0) {
    await redis.del(keys);
  }
  console.log(`Deleted ${keys.length} session keys.`);
};

export { clearCache };

import emailQueue from '@/lib/queue';

interface Body {
  email: string;
  token: string;
}

type Token = string | undefined;
type Tokens = string[] | undefined;

const getToken = async <T extends boolean = false>(
  userEmail: string,
  all?: T
): Promise<T extends true ? Tokens : Token> => {
  try {
    const jobs = await emailQueue.getJobs(['waiting']);

    if (all) {
      return jobs
        .filter(({ data: { email } }) => email === userEmail)
        .map((job) => (job.data as Body).token) as T extends true
        ? Tokens
        : Token;
    }
    return jobs.find(
      ({ name, data: { email } }) =>
        email === userEmail && name === 'send-verification-email'
    )?.data.token as T extends true ? Tokens : Token;
  } catch (error) {
    throw error;
  }
};

export default getToken;

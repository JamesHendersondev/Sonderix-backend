import emailQueue from '@/lib/queue';

interface Body {
  email: string;
  token: string;
}

type Token = string | undefined;
type Tokens = string[] | undefined;

const getToken = async <T extends boolean = false>(
  userEmail: string,
  jobName: string,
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
    const temp = jobs
      .filter(
        ({ name, data: { email } }) => email === userEmail && name === jobName
      )
      .sort((a, b) => b.timestamp - a.timestamp)[0]?.data
      .token as T extends true ? Tokens : Token;

    return temp;
  } catch (error) {
    throw error;
  }
};

export default getToken;

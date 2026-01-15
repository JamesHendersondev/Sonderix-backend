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
  all?: T,
  excludeToken?: string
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

    const matchingJobs = jobs.filter(
      ({ name, data: { email } }) => email === userEmail && name === jobName
    );

    const sortedJobs = matchingJobs.sort((a, b) => b.timestamp - a.timestamp);

    const job = sortedJobs.find((j) => {
      const t = (j.data as Body).token;
      return t !== excludeToken;
    });

    return job?.data.token as T extends true ? Tokens : Token;
  } catch (error) {
    throw error;
  }
};

export default getToken;

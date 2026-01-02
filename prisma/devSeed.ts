import {
  Plan,
  PrismaClient,
  Role,
  SubscriptionStatus,
  VerificationTokenPurpose,
} from '@prisma/client';

loadEnvFile();

import { loadEnvFile } from 'node:process';

import { logger } from '@/lib/logger';
import { hashPassword } from '@/shared/utils/password';

const prisma = new PrismaClient();

type SubscriptionSeed = {
  plan: Plan;
  status: SubscriptionStatus;
  stripeSubscriptionId: string;
  currentPeriodEnd: Date;
};

type AuthenticatorSeed = {
  active: boolean;
  hashedRecoveryCodes: string[];
  hashedEmailCode?: string;
  encryptedTotpSecret?: string | null;
};

type SessionSeed = {
  ipAddress?: string | null;
  userAgent?: string | null;
  expires: Date;
};

type VerificationTokenSeed = {
  purpose: VerificationTokenPurpose;
  expires: Date;
  tokenSeed: string;
};

type UserSeed = {
  email: string;
  password: string;
  name?: string;
  role?: Role;
  emailVerifiedAt?: Date | null;
  stripeCustomerId?: string;
  subscription?: SubscriptionSeed;
  authenticator?: AuthenticatorSeed;
  sessions?: SessionSeed[];
  verificationTokens?: VerificationTokenSeed[];
};

const hoursFromNow = (hours: number): Date =>
  new Date(Date.now() + hours * 60 * 60 * 1000);
const daysFromNow = (days: number): Date => hoursFromNow(days * 24);
const daysAgo = (days: number): Date =>
  new Date(Date.now() - days * 24 * 60 * 60 * 1000);

const baseUserSeeds: UserSeed[] = [
  {
    email: 'admin@sonderix.dev',
    password: 'AdminPass123!',
    name: 'Adelaide Admin',
    role: Role.ADMIN,
    emailVerifiedAt: daysAgo(15),
    stripeCustomerId: 'cus_admin_primary',
    subscription: {
      plan: Plan.ENTERPRISE,
      status: SubscriptionStatus.ACTIVE,
      stripeSubscriptionId: 'sub_admin_primary',
      currentPeriodEnd: daysFromNow(120),
    },
    authenticator: {
      active: true,
      hashedRecoveryCodes: [
        'ADMIN-RECOVERY-1',
        'ADMIN-RECOVERY-2',
        'ADMIN-RECOVERY-3',
      ],
      hashedEmailCode: 'ADMIN-EMAIL-CODE',
      encryptedTotpSecret: 'encrypted:totp:primary-admin',
    },
    sessions: [
      {
        ipAddress: '10.0.0.12',
        userAgent: 'Mozilla/5.0 (Macintosh) Chrome/129.0',
        expires: daysFromNow(45),
      },
      {
        ipAddress: '172.16.4.55',
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5)',
        expires: daysFromNow(7),
      },
    ],
    verificationTokens: [
      {
        purpose: VerificationTokenPurpose.EMAIL_VERIFICATION,
        expires: daysFromNow(2),
        tokenSeed: 'admin@sonderix.dev-verify',
      },
    ],
  },
  {
    email: 'ops.admin@sonderix.dev',
    password: 'AdminOps456!',
    name: 'Oswald Operations',
    role: Role.ADMIN,
    stripeCustomerId: 'cus_ops_admin',
    subscription: {
      plan: Plan.PRO,
      status: SubscriptionStatus.ACTIVE,
      stripeSubscriptionId: 'sub_ops_admin',
      currentPeriodEnd: daysFromNow(60),
    },
    sessions: [
      {
        ipAddress: '192.168.2.20',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        expires: daysFromNow(15),
      },
    ],
    verificationTokens: [
      {
        purpose: VerificationTokenPurpose.EMAIL_VERIFICATION,
        expires: daysFromNow(1),
        tokenSeed: 'ops-admin-email-verify',
      },
    ],
  },
  {
    email: 'member.pro@sonderix.dev',
    password: 'MemberPro789!',
    name: 'Prisha Pro',
    emailVerifiedAt: daysAgo(5),
    stripeCustomerId: 'cus_member_pro',
    subscription: {
      plan: Plan.PRO,
      status: SubscriptionStatus.ACTIVE,
      stripeSubscriptionId: 'sub_member_pro',
      currentPeriodEnd: daysFromNow(25),
    },
    authenticator: {
      active: false,
      hashedRecoveryCodes: ['PRO-RECOVERY-1', 'PRO-RECOVERY-2'],
      encryptedTotpSecret: 'encrypted:totp:member-pro',
    },
    sessions: [
      {
        ipAddress: '172.20.10.5',
        userAgent: 'Mozilla/5.0 (Linux; Android 14)',
        expires: daysFromNow(10),
      },
      {
        ipAddress: '10.10.10.40',
        userAgent: 'Mozilla/5.0 (Macintosh) Safari/17.5',
        expires: daysFromNow(5),
      },
    ],
  },
  {
    email: 'member.canceled@sonderix.dev',
    password: 'CanceledMember321!',
    name: 'Carmen Canceled',
    emailVerifiedAt: daysAgo(30),
    stripeCustomerId: 'cus_member_canceled',
    subscription: {
      plan: Plan.STARTER,
      status: SubscriptionStatus.CANCELED,
      stripeSubscriptionId: 'sub_member_canceled',
      currentPeriodEnd: daysAgo(10),
    },
    sessions: [
      {
        ipAddress: '203.0.113.45',
        userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X)',
        expires: daysFromNow(2),
      },
    ],
    verificationTokens: [
      {
        purpose: VerificationTokenPurpose.PASSWORD_RESET,
        expires: hoursFromNow(6),
        tokenSeed: 'canceled-reset-token',
      },
    ],
  },
  {
    email: 'member.pastdue@sonderix.dev',
    password: 'PastDueMember654!',
    name: 'Pavel Pastdue',
    stripeCustomerId: 'cus_member_pastdue',
    subscription: {
      plan: Plan.ENTERPRISE,
      status: SubscriptionStatus.PAST_DUE,
      stripeSubscriptionId: 'sub_member_pastdue',
      currentPeriodEnd: daysAgo(3),
    },
    authenticator: {
      active: true,
      hashedRecoveryCodes: ['PASTDUE-RECOVERY-1', 'PASTDUE-RECOVERY-2'],
      hashedEmailCode: 'PASTDUE-EMAIL-CODE',
      encryptedTotpSecret: 'encrypted:totp:member-pastdue',
    },
    verificationTokens: [
      {
        purpose: VerificationTokenPurpose.PASSWORD_RESET,
        expires: daysFromNow(3),
        tokenSeed: 'pastdue-password-reset',
      },
    ],
  },
  {
    email: 'member.security@sonderix.dev',
    password: 'SecureMember987!',
    name: 'Serena Security',
    emailVerifiedAt: daysAgo(2),
    authenticator: {
      active: false,
      hashedRecoveryCodes: [
        'SECURE-RECOVERY-1',
        'SECURE-RECOVERY-2',
        'SECURE-RECOVERY-3',
      ],
      encryptedTotpSecret: 'encrypted:totp:member-security',
    },
    sessions: [
      {
        ipAddress: '198.51.100.22',
        userAgent: 'Mozilla/5.0 (X11; Ubuntu; Linux x86_64)',
        expires: daysFromNow(20),
      },
    ],
  },
  {
    email: 'member.sessions@sonderix.dev',
    password: 'SessionsMember852!',
    name: 'Samuel Sessions',
    emailVerifiedAt: daysAgo(1),
    sessions: [
      {
        ipAddress: '192.0.2.10',
        userAgent: 'Mozilla/5.0 (Windows NT 11.0; Win64; x64)',
        expires: hoursFromNow(12),
      },
      {
        ipAddress: '192.0.2.11',
        userAgent: 'Mozilla/5.0 (Linux; Android 13)',
        expires: hoursFromNow(48),
      },
      {
        ipAddress: '192.0.2.12',
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5)',
        expires: daysFromNow(14),
      },
    ],
  },
  {
    email: 'member.basic@sonderix.dev',
    password: 'BasicMember147!',
    name: 'Bianca Basic',
  },
  {
    email: 'member.pending@sonderix.dev',
    password: 'PendingMember369!',
    name: 'Percy Pending',
    verificationTokens: [
      {
        purpose: VerificationTokenPurpose.EMAIL_VERIFICATION,
        expires: daysFromNow(3),
        tokenSeed: 'pending-email-verify',
      },
      {
        purpose: VerificationTokenPurpose.PASSWORD_RESET,
        expires: daysFromNow(4),
        tokenSeed: 'pending-password-reset',
      },
    ],
  },
  {
    email: 'member.enterprise@sonderix.dev',
    password: 'EnterpriseMember258!',
    name: 'Evelyn Enterprise',
    emailVerifiedAt: daysAgo(20),
    stripeCustomerId: 'cus_member_enterprise',
    subscription: {
      plan: Plan.ENTERPRISE,
      status: SubscriptionStatus.ACTIVE,
      stripeSubscriptionId: 'sub_member_enterprise',
      currentPeriodEnd: daysFromNow(180),
    },
    authenticator: {
      active: true,
      hashedRecoveryCodes: ['ENTERPRISE-RECOVERY-1', 'ENTERPRISE-RECOVERY-2'],
      hashedEmailCode: 'ENTERPRISE-EMAIL-CODE',
      encryptedTotpSecret: 'encrypted:totp:member-enterprise',
    },
    sessions: [
      {
        ipAddress: '100.64.0.15',
        userAgent: 'Mozilla/5.0 (Macintosh; Apple Silicon)',
        expires: daysFromNow(90),
      },
    ],
  },
];

const planCycle = [Plan.STARTER, Plan.PRO, Plan.ENTERPRISE] as const;
const statusCycle = [
  SubscriptionStatus.ACTIVE,
  SubscriptionStatus.CANCELED,
  SubscriptionStatus.PAST_DUE,
] as const;

const bulkMemberSeeds: UserSeed[] = Array.from({ length: 100 }, (_, index) => {
  const memberNumber = index + 1;
  const email = `member.load${memberNumber}@sonderix.dev`;
  const password = `LoadMember${memberNumber.toString().padStart(3, '0')}!`;
  const name = `Load Test Member ${memberNumber.toString().padStart(3, '0')}`;
  const includeSubscription = memberNumber % 2 === 0;
  const includeAuthenticator = memberNumber % 3 === 0;
  const includeSessions = memberNumber % 5 !== 0;
  const includeVerificationTokens = memberNumber % 4 === 0;

  const stripeCustomerId: string | undefined = includeSubscription
    ? `cus_load_${memberNumber}`
    : undefined;

  const subscription: SubscriptionSeed | undefined = includeSubscription
    ? {
        plan: planCycle[index % planCycle.length],
        status: statusCycle[index % statusCycle.length],
        stripeSubscriptionId: `sub_load_${memberNumber}`,
        currentPeriodEnd:
          statusCycle[index % statusCycle.length] ===
          SubscriptionStatus.CANCELED
            ? daysAgo(7)
            : daysFromNow(30 + (index % 3) * 15),
      }
    : undefined;

  const authenticator: AuthenticatorSeed | undefined = includeAuthenticator
    ? {
        active: memberNumber % 6 !== 0,
        hashedRecoveryCodes: [
          `LOAD-${memberNumber}-RECOVERY-1`,
          `LOAD-${memberNumber}-RECOVERY-2`,
        ],
        hashedEmailCode:
          memberNumber % 9 === 0
            ? `LOAD-${memberNumber}-EMAIL-CODE`
            : undefined,
        encryptedTotpSecret:
          memberNumber % 4 === 0
            ? `encrypted:totp:load-${memberNumber.toString().padStart(3, '0')}`
            : null,
      }
    : undefined;

  const sessions: SessionSeed[] | undefined = includeSessions
    ? Array.from(
        { length: Math.min((memberNumber % 3) + 1, 3) },
        (_, sessionIndex) => ({
          ipAddress: `198.51.100.${(memberNumber + sessionIndex) % 255}`,
          userAgent:
            sessionIndex % 2 === 0
              ? 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
              : 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5)',
          expires:
            sessionIndex === 0
              ? daysFromNow(7 + (memberNumber % 5))
              : hoursFromNow(12 * (sessionIndex + 1)),
        })
      )
    : undefined;

  const verificationTokens: VerificationTokenSeed[] | undefined =
    includeVerificationTokens
      ? [
          {
            purpose: VerificationTokenPurpose.EMAIL_VERIFICATION,
            expires: daysFromNow(3),
            tokenSeed: `load-${memberNumber}-verify`,
          },
          {
            purpose: VerificationTokenPurpose.PASSWORD_RESET,
            expires: daysFromNow(5),
            tokenSeed: `load-${memberNumber}-reset`,
          },
        ]
      : undefined;

  return {
    email,
    password,
    name,
    emailVerifiedAt:
      memberNumber % 3 === 0 ? daysAgo(10 + (memberNumber % 5)) : undefined,
    stripeCustomerId,
    subscription,
    authenticator,
    sessions,
    verificationTokens,
  };
});

const userSeeds: UserSeed[] = [...baseUserSeeds, ...bulkMemberSeeds];

async function main(): Promise<void> {
  logger.info({ total: userSeeds.length }, 'Starting dev seed run');

  await prisma.$transaction([
    prisma.session.deleteMany(),
    prisma.verificationToken.deleteMany(),
    prisma.authenticator.deleteMany(),
    prisma.subscription.deleteMany(),
    prisma.user.deleteMany(),
  ]);

  logger.info('Cleared existing seeded data');

  const createdEmails: string[] = [];
  let index = 0;

  for (const seed of userSeeds) {
    index += 1;
    logger.info(
      { index, total: userSeeds.length, email: seed.email },
      'Seeding dev user'
    );

    const hashedPassword = await hashPassword(seed.password);

    const hashedRecoveryCodes = seed.authenticator?.hashedRecoveryCodes
      ? await Promise.all(
          seed.authenticator.hashedRecoveryCodes.map(async (code) =>
            hashPassword(code)
          )
        )
      : undefined;

    const hashedEmailCode = seed.authenticator?.hashedEmailCode
      ? await hashPassword(seed.authenticator.hashedEmailCode)
      : undefined;

    const verificationTokenData = seed.verificationTokens
      ? await Promise.all(
          seed.verificationTokens.map(async (token) => ({
            purpose: token.purpose,
            expires: token.expires,
            hashedToken: await hashPassword(token.tokenSeed),
          }))
        )
      : [];

    await prisma.user.create({
      data: {
        email: seed.email,
        name: seed.name,
        role: seed.role ?? Role.MEMBER,
        emailVerified: seed.emailVerifiedAt ?? null,
        hashedPassword,
        stripeCustomerId: seed.stripeCustomerId ?? null,
        subscription: seed.subscription
          ? {
              create: {
                plan: seed.subscription.plan,
                status: seed.subscription.status,
                stripeSubscriptionId: seed.subscription.stripeSubscriptionId,
                currentPeriodEnd: seed.subscription.currentPeriodEnd,
              },
            }
          : undefined,
        authenticator: seed.authenticator
          ? {
              create: {
                active: seed.authenticator.active,
                hashedRecoveryCodes: hashedRecoveryCodes ?? [],
                hashedEmailCode,
                encryptedTotpSecret:
                  seed.authenticator.encryptedTotpSecret ?? null,
              },
            }
          : undefined,
        sessions: seed.sessions?.length
          ? {
              create: await Promise.all(
                seed.sessions.map(async (session) => ({
                  ipAddress: session.ipAddress ?? '0.0.0.0',
                  ipCountry: 'Unknown',
                  userAgent: session.userAgent ?? 'Unknown',
                  expires: session.expires,
                  tokenHash: await hashPassword(
                    `${seed.email}-${session.expires.getTime()}`
                  ),
                }))
              ),
            }
          : undefined,

        verificationToken: verificationTokenData.length
          ? {
              create: verificationTokenData.map((token) => ({
                purpose: token.purpose,
                expires: token.expires,
                hashedToken: token.hashedToken,
              })),
            }
          : undefined,
      },
    });

    createdEmails.push(seed.email);

    if (index % 25 === 0 || index === userSeeds.length) {
      logger.info(
        { index, total: userSeeds.length },
        'Progress update for dev seed'
      );
    }
  }

  logger.info({ count: createdEmails.length }, 'Finished dev seed run');
}

try {
  await main();
} catch (error: unknown) {
  logger.error({ error }, 'Failed to run dev seed');
  console.error('Failed to run dev seed:', error);
  process.exit(1);
} finally {
  await prisma.$disconnect();
  logger.info('Disconnected prisma client after dev seed run');
}

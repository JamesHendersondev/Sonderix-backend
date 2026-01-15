import { container } from 'tsyringe';

import { AccountController } from '@/modules/account/account.controller';
import { AccountService } from '@/modules/account/account.service';
import { AdminController } from '@/modules/admin/admin.controller';
import { AdminRepository } from '@/modules/admin/admin.repository';
import { AdminService } from '@/modules/admin/admin.service';
import { AuditRepository } from '@/modules/audit/audit.repository';
import { AuditService } from '@/modules/audit/audit.service';
import { AuthController } from '@/modules/auth/auth.controller';
import { AuthRepository } from '@/modules/auth/auth.repository';
import { AuthService } from '@/modules/auth/auth.service';
import { JwksController } from '@/modules/auth/jwks.controller';
import { BillingController } from '@/modules/billing/billing.controller';
import { BillingRepository } from '@/modules/billing/billing.repository';
import { BillingService } from '@/modules/billing/billing.service';
import { CacheInvalidationRepository } from '@/modules/cache/cache-invalidation.repository';
import { HealthController } from '@/modules/health/health.controller';
import { HealthRepository } from '@/modules/health/health.repository';
import { TfaController } from '@/modules/tfa/tfa.controller';
import { TfaRepository } from '@/modules/tfa/tfa.repository';
import { TfaService } from '@/modules/tfa/tfa.service';
import { UserGuardService } from '@/modules/users/user-guard.service';
import { UsersController } from '@/modules/users/users.controller';
import { UserRepository } from '@/modules/users/users.repository';
import { UserService } from '@/modules/users/users.service';
import { CacheService } from '@/shared/services/cache.service';

// Audit Module
container.registerSingleton(AuditRepository);
container.registerSingleton(AuditService);

// Auth Module
container.registerSingleton(AuthRepository);
container.registerSingleton(AuthService);
container.registerSingleton(AuthController);
container.registerSingleton(JwksController);

// Users Module
container.registerSingleton(UserRepository);
container.registerSingleton(UserService);
container.registerSingleton(UserGuardService);
container.registerSingleton(UsersController);

// Admin Module
container.registerSingleton(AdminRepository);
container.registerSingleton(AdminService);
container.registerSingleton(AdminController);

// Billing Module
container.registerSingleton(BillingRepository);
container.registerSingleton(BillingService);
container.registerSingleton(BillingController);

// TFA Module
container.registerSingleton(TfaRepository);
container.registerSingleton(TfaService);
container.registerSingleton(TfaController);

// Account Module
container.registerSingleton(AccountService);
container.registerSingleton(AccountController);

// Health Module
container.registerSingleton(HealthRepository);
container.registerSingleton(HealthController);

// Cache Module
container.registerSingleton(CacheService);
container.registerSingleton(CacheInvalidationRepository);

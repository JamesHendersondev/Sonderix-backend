import { AuthController } from '@/modules/auth/auth.controller';
import { AuthRepository } from '@/modules/auth/auth.repository';
import { AuthService } from '@/modules/auth/auth.service';
import { UsersController } from '@/modules/users/users.controller';
import { UserRepository } from '@/modules/users/users.repository';
import { UserService } from '@/modules/users/users.service';

import { AccountController } from './modules/account/account.controller';
import { AccountService } from './modules/account/account.service';
import { AdminController } from './modules/admin/admin.controller';
import { AdminRepository } from './modules/admin/admin.repository';
import { AdminService } from './modules/admin/admin.service';
import { BillingController } from './modules/billing/billing.controller';
import { BillingRepository } from './modules/billing/billing.repository';
import { BillingService } from './modules/billing/billing.service';
import { HealthController } from './modules/health/health.controller';
import { HealthRepository } from './modules/health/health.repository';
import { TfaController } from './modules/tfa/tfa.controller';
import { TfaRepository } from './modules/tfa/tfa.repository';
import { TfaService } from './modules/tfa/tfa.service';
import { UserGuardService } from './modules/users/user-guard.service';

// ----------- Repository -----------
export const authRepository = new AuthRepository();
export const userRepository = new UserRepository();
export const tfaRepository = new TfaRepository();
export const billingRepository = new BillingRepository();
export const adminRepository = new AdminRepository();
export const healthRepository = new HealthRepository();

// ----------- Other -----------
export const userGuardService = new UserGuardService(userRepository);

// ----------- Services -----------
export const authService = new AuthService(
  authRepository,
  tfaRepository,
  userGuardService,
  userRepository
);
export const userService = new UserService(userGuardService, userRepository);
export const tfaService = new TfaService(userGuardService, tfaRepository);
export const billingService = new BillingService(
  billingRepository,
  userGuardService,
  userRepository
);
export const adminService = new AdminService(adminRepository);
export const accountService = new AccountService(
  userGuardService,
  userRepository
);

// ----------- Controllers -----------
export const authController = new AuthController(authService);
export const usersController = new UsersController(userService);
export const tfaController = new TfaController(tfaService);
export const billingController = new BillingController(billingService);
export const adminController = new AdminController(adminService);
export const healthController = new HealthController(healthRepository);
export const accountController = new AccountController(accountService);

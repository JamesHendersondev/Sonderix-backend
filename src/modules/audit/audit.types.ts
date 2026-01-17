export enum AuditAction {
  AUTH_LOGIN = 'AUTH_LOGIN',
  AUTH_REGISTER = 'AUTH_REGISTER',
  AUTH_PASSWORD_CHANGE = 'AUTH_PASSWORD_CHANGE',
  USER_UPDATE_PROFILE = 'USER_UPDATE_PROFILE',
  ADMIN_USER_DELETE = 'ADMIN_USER_DELETE',
  ADMIN_USER_ROLE_UPDATE = 'ADMIN_USER_ROLE_UPDATE',
  ADMIN_USER_UNLOCK = 'ADMIN_USER_UNLOCK',
}

export type CreateAuditLogInput = {
  action: AuditAction;
  actorId?: string;
  actorIp?: string;
  targetId?: string;
  details?: Record<string, unknown>;
  requestId?: string;
};

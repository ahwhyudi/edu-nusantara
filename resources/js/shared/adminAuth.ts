import type { AdminRole, AdminUser } from './types';

export const SUPER_ADMIN_UID = 'rlwz4BQrFbZggQS4JLJvE8iCrcy2';
export const SUPER_ADMIN_EMAIL = 'albarokahdesign13@gmail.com';

export const ADMIN_ROLE_LABELS: Record<AdminRole, string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  presenter: 'Pemateri',
};

export interface AuthIdentityInput {
  uid?: string | null;
  email?: string | null;
  emailVerified?: boolean | null;
}

export interface AdminAuthorizationResult {
  authorized: boolean;
  role: AdminRole | null;
  isBootstrappedSuperAdmin: boolean;
}

export function isValidAdminRole(role: unknown): role is AdminRole {
  return role === 'super_admin' || role === 'admin' || role === 'presenter';
}

export function isBootstrappedSuperAdminIdentity(identity: AuthIdentityInput): boolean {
  if (!identity.emailVerified) return false;
  if (!identity.uid || identity.uid !== SUPER_ADMIN_UID) return false;
  const normalizedEmail = identity.email?.trim().toLowerCase() ?? '';
  return normalizedEmail === SUPER_ADMIN_EMAIL;
}

export function resolveAuthorizedAdminRole(
  identity: AuthIdentityInput,
  adminRecord: Partial<AdminUser> | null | undefined
): AdminAuthorizationResult {
  if (!identity.uid || !identity.emailVerified) {
    return {
      authorized: false,
      role: null,
      isBootstrappedSuperAdmin: false,
    };
  }

  if (isBootstrappedSuperAdminIdentity(identity)) {
    return {
      authorized: true,
      role: 'super_admin',
      isBootstrappedSuperAdmin: true,
    };
  }

  if (
    adminRecord &&
    isValidAdminRole(adminRecord.role) &&
    (!adminRecord.uid || adminRecord.uid === identity.uid)
  ) {
    return {
      authorized: true,
      role: adminRecord.role,
      isBootstrappedSuperAdmin: false,
    };
  }

  return {
    authorized: false,
    role: null,
    isBootstrappedSuperAdmin: false,
  };
}

export function canManageAdminRoles(role: AdminRole | null | undefined): boolean {
  return role === 'super_admin';
}

export function canCreateEvents(role: AdminRole | null | undefined): boolean {
  return role === 'super_admin' || role === 'admin';
}

export function canEditOrDeleteEvent(
  role: AdminRole | null | undefined,
  eventOwnerUid?: string | null,
  currentUid?: string | null
): boolean {
  if (role === 'super_admin') return true;
  if (role === 'admin') {
    return Boolean(eventOwnerUid && currentUid && eventOwnerUid === currentUid);
  }
  return false;
}

export function canManageEventResources(
  role: AdminRole | null | undefined,
  eventOwnerUid?: string | null,
  currentUid?: string | null
): boolean {
  return canEditOrDeleteEvent(role, eventOwnerUid, currentUid);
}

export function canDeleteMaterials(
  role: AdminRole | null | undefined,
  eventOwnerUid?: string | null,
  currentUid?: string | null
): boolean {
  return canManageEventResources(role, eventOwnerUid, currentUid);
}

export function canResetLeaderboard(
  role: AdminRole | null | undefined,
  eventOwnerUid?: string | null,
  currentUid?: string | null
): boolean {
  return canManageEventResources(role, eventOwnerUid, currentUid);
}

export function canManageAppSettings(role: AdminRole | null | undefined): boolean {
  return role === 'super_admin' || role === 'admin';
}

export function canUploadPresentations(role: AdminRole | null | undefined): boolean {
  return role === 'super_admin' || role === 'admin' || role === 'presenter';
}

export function canControlLiveSession(role: AdminRole | null | undefined): boolean {
  return role === 'super_admin' || role === 'admin' || role === 'presenter';
}

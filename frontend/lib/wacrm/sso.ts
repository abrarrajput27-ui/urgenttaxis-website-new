import { createHmac } from 'node:crypto';

export type WacrmAccountRole = 'owner' | 'admin' | 'agent' | 'viewer';

export function mapCrmRoleToWacrmRole(crmRole: string): WacrmAccountRole {
  switch (crmRole) {
    case 'super_admin':
      return 'owner';
    case 'admin':
      return 'admin';
    case 'booking_manager':
    case 'dispatcher':
      return 'agent';
    default:
      return 'viewer';
  }
}

export function pickPrimaryCrmRole(roles: string[]): string {
  const priority = ['super_admin', 'admin', 'booking_manager', 'dispatcher', 'finance', 'billing_clerk'];
  for (const r of priority) {
    if (roles.includes(r)) return r;
  }
  return roles[0] || 'viewer';
}

export function signWacrmSsoAssertion(
  params: {
    email: string;
    fullName: string;
    crmRole: string;
    wacrmRole: WacrmAccountRole;
    target: string;
  },
  secret: string,
  ttlSeconds = 60,
): string {
  const iat = Math.floor(Date.now() / 1000);
  const payload = {
    ...params,
    iat,
    exp: iat + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export interface AdminTeamAccount {
  id: string;
  name: string;
  role: 'admin_team' | 'partner' | 'company';
  phone: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
  upiId: string;
  accountDetail: string; // Combined summary for bank/UPI auto-fill
}

const STORAGE_KEY = 'ut_admin_team_accounts_v1';

export const DEFAULT_ADMIN_TEAM_ACCOUNTS: AdminTeamAccount[] = [
  {
    id: 'zubair-rajput',
    name: 'Zubair Rajput',
    role: 'admin_team',
    phone: '',
    bankName: '',
    accountNumber: '',
    ifsc: '',
    upiId: '',
    accountDetail: '',
  },
  {
    id: 'imran',
    name: 'Imran',
    role: 'admin_team',
    phone: '',
    bankName: '',
    accountNumber: '',
    ifsc: '',
    upiId: '',
    accountDetail: '',
  },
  {
    id: 'mantsha',
    name: 'Mantsha',
    role: 'admin_team',
    phone: '',
    bankName: '',
    accountNumber: '',
    ifsc: '',
    upiId: '',
    accountDetail: '',
  },
  {
    id: 'admin-ut',
    name: 'Admin (Urgent Taxis)',
    role: 'company',
    phone: '7310651940',
    bankName: '',
    accountNumber: '',
    ifsc: '',
    upiId: '',
    accountDetail: 'Urgent Taxis Desk (7310651940)',
  },
  {
    id: 'ut-current',
    name: 'Urgent Taxis Current Account',
    role: 'company',
    phone: '7310651940',
    bankName: '',
    accountNumber: '',
    ifsc: '',
    upiId: '',
    accountDetail: 'Urgent Taxis Current A/C',
  },
  {
    id: 'mohd-abrar',
    name: 'Mohd Abrar',
    role: 'company',
    phone: '8595066033',
    bankName: '',
    accountNumber: '',
    ifsc: '',
    upiId: '',
    accountDetail: 'Mohd Abrar (8595066033)',
  },
  {
    id: 'agam-chaudhary',
    name: 'Agam Chaudhary (Partner)',
    role: 'partner',
    phone: '9005859887',
    bankName: '',
    accountNumber: '',
    ifsc: '',
    upiId: '',
    accountDetail: 'Agam Chaudhary (9005859887)',
  },
];

export function isAdminTeamName(name: string | null | undefined): boolean {
  const n = String(name || '').trim().toLowerCase();
  if (!n) return false;
  return (
    n.includes('zubair') ||
    n.includes('imran') ||
    n.includes('mantsha') ||
    n.includes('admin') ||
    n.includes('urgent taxis') ||
    n.includes('mohd abrar') ||
    n.includes('abrar')
  );
}

export function isPartnerName(name: string | null | undefined): boolean {
  const n = String(name || '').trim().toLowerCase();
  if (!n) return false;
  return n.includes('agam') || n.includes('partner');
}

export function loadAdminTeamAccounts(): AdminTeamAccount[] {
  if (typeof window === 'undefined') return DEFAULT_ADMIN_TEAM_ACCOUNTS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_ADMIN_TEAM_ACCOUNTS;
    const saved = JSON.parse(raw);
    if (!Array.isArray(saved)) return DEFAULT_ADMIN_TEAM_ACCOUNTS;
    const byId = new Map<string, AdminTeamAccount>();
    for (const def of DEFAULT_ADMIN_TEAM_ACCOUNTS) byId.set(def.id, { ...def });
    for (const item of saved) {
      if (item && typeof item.name === 'string' && item.name.trim()) {
        const key = String(item.id || item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
        const existing = byId.get(key);
        byId.set(key, {
          id: key,
          name: item.name.trim(),
          role: item.role || existing?.role || 'admin_team',
          phone: String(item.phone ?? existing?.phone ?? '').trim(),
          bankName: String(item.bankName ?? existing?.bankName ?? '').trim(),
          accountNumber: String(item.accountNumber ?? existing?.accountNumber ?? '').trim(),
          ifsc: String(item.ifsc ?? existing?.ifsc ?? '').trim(),
          upiId: String(item.upiId ?? existing?.upiId ?? '').trim(),
          accountDetail: String(item.accountDetail ?? existing?.accountDetail ?? '').trim(),
        });
      }
    }
    return Array.from(byId.values());
  } catch {
    return DEFAULT_ADMIN_TEAM_ACCOUNTS;
  }
}

export function saveAdminTeamAccountDetail(
  name: string,
  detail: Partial<Pick<AdminTeamAccount, 'phone' | 'bankName' | 'accountNumber' | 'ifsc' | 'upiId' | 'accountDetail'>>
): AdminTeamAccount[] {
  const list = loadAdminTeamAccounts();
  const cleanName = String(name || '').trim();
  if (!cleanName) return list;
  const idx = list.findIndex((a) => a.name.toLowerCase() === cleanName.toLowerCase());
  const builtDetail =
    detail.accountDetail ||
    [detail.bankName, detail.accountNumber ? `A/C ${detail.accountNumber}` : '', detail.ifsc ? `IFSC ${detail.ifsc}` : '', detail.upiId ? `UPI ${detail.upiId}` : '']
      .filter(Boolean)
      .join(' · ');

  if (idx >= 0) {
    list[idx] = {
      ...list[idx],
      phone: detail.phone !== undefined ? detail.phone : list[idx].phone,
      bankName: detail.bankName !== undefined ? detail.bankName : list[idx].bankName,
      accountNumber: detail.accountNumber !== undefined ? detail.accountNumber : list[idx].accountNumber,
      ifsc: detail.ifsc !== undefined ? detail.ifsc : list[idx].ifsc,
      upiId: detail.upiId !== undefined ? detail.upiId : list[idx].upiId,
      accountDetail: builtDetail || list[idx].accountDetail,
    };
  } else {
    list.push({
      id: cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      name: cleanName,
      role: isPartnerName(cleanName) ? 'partner' : 'admin_team',
      phone: detail.phone || '',
      bankName: detail.bankName || '',
      accountNumber: detail.accountNumber || '',
      ifsc: detail.ifsc || '',
      upiId: detail.upiId || '',
      accountDetail: builtDetail || '',
    });
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch {
      // ignore quota error
    }
  }
  return list;
}

export function findAdminTeamAccount(name: string | null | undefined, accounts?: AdminTeamAccount[]): AdminTeamAccount | undefined {
  const n = String(name || '').trim().toLowerCase();
  if (!n) return undefined;
  const list = accounts || loadAdminTeamAccounts();
  return list.find((a) => a.name.toLowerCase() === n);
}

/** Fetches DB-synced Admin Team & Partner bank/UPI details (works across all devices) and updates local cache. */
export async function syncAdminTeamAccountsFromServer(): Promise<AdminTeamAccount[]> {
  if (typeof window === 'undefined') return DEFAULT_ADMIN_TEAM_ACCOUNTS;
  try {
    const res = await fetch('/api/admin/admin-team-accounts', { cache: 'no-store' });
    const json = await res.json();
    if (res.ok && json?.success && Array.isArray(json.accounts)) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(json.accounts));
      } catch {
        // ignore quota
      }
      return json.accounts;
    }
  } catch {
    // offline fallback
  }
  return loadAdminTeamAccounts();
}

/** Persists Admin Team bank/UPI details to DB so all devices auto-fill without retyping (never stores UTR). */
export async function persistAdminTeamAccountToServer(account: Partial<AdminTeamAccount> & { name: string }): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    const res = await fetch('/api/admin/admin-team-accounts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accounts: [account] }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

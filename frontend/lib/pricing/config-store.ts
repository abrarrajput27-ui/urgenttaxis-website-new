import { supabaseAdmin } from '../supabase/admin';
import {
  CentralFareConfig,
  DEFAULT_CENTRAL_FARE_CONFIG,
} from './demand-surge';

export interface FareConfigAuditEntry {
  id: string;
  version: string;
  action: 'SAVE_DRAFT' | 'APPROVE_PUBLISH' | 'ROLLBACK' | 'SIMULATE';
  actorEmail: string;
  reason: string;
  previousVersion: string;
  timestamp: string;
  snapshot: CentralFareConfig;
}

export interface PersistenceStatus {
  dbPersistent: boolean;
  persistenceBlocker: string | null;
}

let activeConfig: CentralFareConfig = structuredClone(DEFAULT_CENTRAL_FARE_CONFIG);
let draftConfig: CentralFareConfig | null = null;
const auditHistory: FareConfigAuditEntry[] = [];

function missingMigrationMessage(err: unknown): string | null {
  const msg =
    typeof err === 'object' && err !== null && 'message' in err
      ? String((err as { message?: unknown }).message)
      : String(err ?? '');
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  if (
    code === 'PGRST205' ||
    code === 'PGRST202' ||
    msg.includes('fare_configurations') ||
    msg.includes('publish_central_fare_config') ||
    msg.includes('schema cache') ||
    msg.includes('does not exist')
  ) {
    return 'Migration 033_central_fare_config.sql has not been applied to Supabase (table public.fare_configurations or RPC publish_central_fare_config missing).';
  }
  return msg || 'Supabase persistence unavailable.';
}

export function getActiveCentralFareConfig(): CentralFareConfig {
  return activeConfig;
}

export function getDraftCentralFareConfig(): CentralFareConfig | null {
  return draftConfig;
}

export function getFareConfigAuditHistory(): FareConfigAuditEntry[] {
  return auditHistory;
}

export async function loadCentralFareState(): Promise<{
  activeConfig: CentralFareConfig;
  draftConfig: CentralFareConfig | null;
  auditHistory: FareConfigAuditEntry[];
  dbPersistent: boolean;
  persistenceBlocker: string | null;
}> {
  try {
    const admin = supabaseAdmin();
    const [{ data: activeRow, error: activeErr }, { data: draftRow }, { data: auditRows }] =
      await Promise.all([
        admin
          .from('fare_configurations')
          .select('config_json')
          .eq('status', 'active')
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        admin
          .from('fare_configurations')
          .select('config_json')
          .eq('status', 'draft')
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        admin
          .from('pricing_audit_history')
          .select('id, config_version, action, actor_email, reason, previous_version, created_at, snapshot_json')
          .order('created_at', { ascending: false })
          .limit(25),
      ]);

    if (activeErr) {
      return {
        activeConfig,
        draftConfig,
        auditHistory: auditHistory.slice(0, 25),
        dbPersistent: false,
        persistenceBlocker: missingMigrationMessage(activeErr),
      };
    }

    if (activeRow?.config_json) {
      activeConfig = activeRow.config_json as CentralFareConfig;
    }
    if (draftRow?.config_json) {
      draftConfig = draftRow.config_json as CentralFareConfig;
    }
    const dbAudit: FareConfigAuditEntry[] = Array.isArray(auditRows)
      ? auditRows.map((r: any) => ({
          id: r.id,
          version: r.config_version,
          action: r.action,
          actorEmail: r.actor_email,
          reason: r.reason || '',
          previousVersion: r.previous_version || '',
          timestamp: r.created_at,
          snapshot: r.snapshot_json as CentralFareConfig,
        }))
      : auditHistory.slice(0, 25);

    return {
      activeConfig,
      draftConfig,
      auditHistory: dbAudit,
      dbPersistent: true,
      persistenceBlocker: null,
    };
  } catch (err) {
    return {
      activeConfig,
      draftConfig,
      auditHistory: auditHistory.slice(0, 25),
      dbPersistent: false,
      persistenceBlocker: missingMigrationMessage(err),
    };
  }
}

export function saveDraftCentralFareConfig(
  next: CentralFareConfig,
  actorEmail: string,
  reason = 'Admin draft update',
): CentralFareConfig {
  const version = `draft-${Date.now()}`;
  draftConfig = {
    ...structuredClone(next),
    version,
    status: 'draft',
    updatedAt: new Date().toISOString(),
    updatedBy: actorEmail,
  };
  auditHistory.unshift({
    id: `aud-${Date.now()}`,
    version,
    action: 'SAVE_DRAFT',
    actorEmail,
    reason,
    previousVersion: activeConfig.version,
    timestamp: draftConfig.updatedAt,
    snapshot: structuredClone(draftConfig),
  });
  return draftConfig;
}

export async function saveDraftCentralFareConfigDb(
  next: CentralFareConfig,
  actorEmail: string,
  reason = 'Admin draft update',
): Promise<{ draftConfig: CentralFareConfig } & PersistenceStatus> {
  const saved = saveDraftCentralFareConfig(next, actorEmail, reason);
  try {
    const admin = supabaseAdmin();
    const { error } = await admin.from('fare_configurations').insert({
      version: saved.version,
      status: 'draft',
      config_json: saved,
      created_by: actorEmail,
    });
    if (error) {
      return {
        draftConfig: saved,
        dbPersistent: false,
        persistenceBlocker: missingMigrationMessage(error),
      };
    }
    await admin.from('pricing_audit_history').insert({
      config_version: saved.version,
      action: 'SAVE_DRAFT',
      actor_email: actorEmail,
      reason,
      previous_version: activeConfig.version,
      snapshot_json: saved,
    });
    return { draftConfig: saved, dbPersistent: true, persistenceBlocker: null };
  } catch (err) {
    return {
      draftConfig: saved,
      dbPersistent: false,
      persistenceBlocker: missingMigrationMessage(err),
    };
  }
}

export function approveAndPublishCentralFareConfig(
  next: CentralFareConfig,
  actorEmail: string,
  reason = 'Approved and published locally',
): CentralFareConfig {
  const prevVersion = activeConfig.version;
  const version = `2026.12.${auditHistory.length + 2}`;
  activeConfig = {
    ...structuredClone(next),
    version,
    status: 'active',
    updatedAt: new Date().toISOString(),
    updatedBy: actorEmail,
  };
  draftConfig = null;
  auditHistory.unshift({
    id: `aud-${Date.now()}`,
    version,
    action: 'APPROVE_PUBLISH',
    actorEmail,
    reason,
    previousVersion: prevVersion,
    timestamp: activeConfig.updatedAt,
    snapshot: structuredClone(activeConfig),
  });
  return activeConfig;
}

export async function approveAndPublishCentralFareConfigDb(
  next: CentralFareConfig,
  actorEmail: string,
  reason = 'Approved and published',
): Promise<{ activeConfig: CentralFareConfig } & PersistenceStatus> {
  const prevVersion = activeConfig.version;
  const published = approveAndPublishCentralFareConfig(next, actorEmail, reason);
  try {
    const admin = supabaseAdmin();
    const { error } = await admin.rpc('publish_central_fare_config', {
      p_version: published.version,
      p_config_json: published,
      p_actor_email: actorEmail,
      p_reason: reason,
      p_previous_version: prevVersion,
    });
    if (error) {
      return {
        activeConfig: published,
        dbPersistent: false,
        persistenceBlocker: missingMigrationMessage(error),
      };
    }
    return { activeConfig: published, dbPersistent: true, persistenceBlocker: null };
  } catch (err) {
    return {
      activeConfig: published,
      dbPersistent: false,
      persistenceBlocker: missingMigrationMessage(err),
    };
  }
}

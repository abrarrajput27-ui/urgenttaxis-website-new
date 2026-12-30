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

interface GlobalFareStore {
  activeConfig: CentralFareConfig;
  draftConfig: CentralFareConfig | null;
  auditHistory: FareConfigAuditEntry[];
}

const g = globalThis as typeof globalThis & { __urgentTaxisFareStore?: GlobalFareStore };
if (!g.__urgentTaxisFareStore) {
  g.__urgentTaxisFareStore = {
    activeConfig: structuredClone(DEFAULT_CENTRAL_FARE_CONFIG),
    draftConfig: null,
    auditHistory: [],
  };
}
const store = g.__urgentTaxisFareStore;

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
  return store.activeConfig;
}

export function getDraftCentralFareConfig(): CentralFareConfig | null {
  return store.draftConfig;
}

export function getFareConfigAuditHistory(): FareConfigAuditEntry[] {
  return store.auditHistory;
}

const FALLBACK_CAT = 'central_fare_config_store';

async function saveFallbackConfig(key: 'active' | 'draft', cfg: CentralFareConfig, actorEmail: string, action: string, reason: string, previousVersion: string): Promise<boolean> {
  try {
    const admin = supabaseAdmin();
    // 1. Try direct table insert into fare_configurations (when table exists but RPC is missing)
    const tblRes = await admin.from('fare_configurations').insert({
      version: cfg.version,
      status: key,
      config_json: cfg,
      created_by: actorEmail,
    });
    if (!tblRes.error) {
      if (key === 'active') {
        // Demote previous active rows safely so only latest active applies
        await admin
          .from('fare_configurations')
          .update({ status: 'archived' })
          .eq('status', 'active')
          .neq('version', cfg.version);
      }
      await admin.from('pricing_audit_history').insert({
        config_version: cfg.version,
        action,
        actor_email: actorEmail,
        reason,
        previous_version: previousVersion,
        snapshot_json: cfg,
      });
      return true;
    }
    // 2. Zero-migration fallback to crm_master_options
    const optRes = await admin.from('crm_master_options').upsert(
      {
        category: FALLBACK_CAT,
        value: key,
        normalized_value: key,
        metadata: { cfg, actorEmail, reason, previousVersion, action, updatedAt: new Date().toISOString() },
      },
      { onConflict: 'category,normalized_value' }
    );
    return !optRes.error;
  } catch {
    return false;
  }
}

async function loadFallbackConfig(): Promise<{ active: CentralFareConfig | null; draft: CentralFareConfig | null }> {
  try {
    const admin = supabaseAdmin();
    const { data } = await admin
      .from('crm_master_options')
      .select('normalized_value, metadata')
      .eq('category', FALLBACK_CAT);
    let active: CentralFareConfig | null = null;
    let draft: CentralFareConfig | null = null;
    for (const row of data || []) {
      const m = (row as any).metadata;
      if (row.normalized_value === 'active' && m?.cfg) active = m.cfg as CentralFareConfig;
      if (row.normalized_value === 'draft' && m?.cfg) draft = m.cfg as CentralFareConfig;
    }
    return { active, draft };
  } catch {
    return { active: null, draft: null };
  }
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
    const [{ data: activeRow, error: activeErr }, { data: draftRow }, { data: auditRows }, fb] =
      await Promise.all([
        admin
          .from('fare_configurations')
          .select('config_json, updated_at')
          .eq('status', 'active')
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        admin
          .from('fare_configurations')
          .select('config_json, updated_at')
          .eq('status', 'draft')
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        admin
          .from('pricing_audit_history')
          .select('id, config_version, action, actor_email, reason, previous_version, created_at, snapshot_json')
          .order('created_at', { ascending: false })
          .limit(25),
        loadFallbackConfig(),
      ]);

    const tblActive = (activeRow?.config_json as CentralFareConfig | undefined) || null;
    const tblActiveTs = tblActive?.updatedAt || (activeRow as any)?.updated_at || '';
    const fbActiveTs = fb.active?.updatedAt || '';

    // Always prefer the NEWEST persisted active config (table vs crm_master_options fallback)
    const useFallbackActive = Boolean(fb.active && (!tblActive || fbActiveTs >= tblActiveTs));
    if (useFallbackActive && fb.active) {
      store.activeConfig = fb.active;
    } else if (tblActive) {
      store.activeConfig = tblActive;
    }

    const tblDraft = (draftRow?.config_json as CentralFareConfig | undefined) || null;
    const tblDraftTs = tblDraft?.updatedAt || (draftRow as any)?.updated_at || '';
    const fbDraftTs = fb.draft?.updatedAt || '';
    if (fb.draft && (!tblDraft || fbDraftTs >= tblDraftTs)) {
      store.draftConfig = fb.draft;
    } else if (tblDraft) {
      store.draftConfig = tblDraft;
    }

    if (activeErr && !fb.active && !fb.draft) {
      return {
        activeConfig: store.activeConfig,
        draftConfig: store.draftConfig,
        auditHistory: store.auditHistory.slice(0, 25),
        dbPersistent: false,
        persistenceBlocker: missingMigrationMessage(activeErr),
      };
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
      : store.auditHistory.slice(0, 25);

    return {
      activeConfig: store.activeConfig,
      draftConfig: store.draftConfig,
      auditHistory: dbAudit,
      dbPersistent: true,
      persistenceBlocker: null,
    };
  } catch (err) {
    return {
      activeConfig: store.activeConfig,
      draftConfig: store.draftConfig,
      auditHistory: store.auditHistory.slice(0, 25),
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
  store.draftConfig = {
    ...structuredClone(next),
    version,
    status: 'draft',
    updatedAt: new Date().toISOString(),
    updatedBy: actorEmail,
  };
  store.auditHistory.unshift({
    id: `aud-${Date.now()}`,
    version,
    action: 'SAVE_DRAFT',
    actorEmail,
    reason,
    previousVersion: store.activeConfig.version,
    timestamp: store.draftConfig.updatedAt,
    snapshot: structuredClone(store.draftConfig),
  });
  return store.draftConfig;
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
      const okFb = await saveFallbackConfig('draft', saved, actorEmail, 'SAVE_DRAFT', reason, store.activeConfig.version);
      if (okFb) return { draftConfig: saved, dbPersistent: true, persistenceBlocker: null };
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
      previous_version: store.activeConfig.version,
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
  const prevVersion = store.activeConfig.version;
  const version = `2026.12.${store.auditHistory.length + 2}`;
  store.activeConfig = {
    ...structuredClone(next),
    version,
    status: 'active',
    updatedAt: new Date().toISOString(),
    updatedBy: actorEmail,
  };
  store.draftConfig = null;
  store.auditHistory.unshift({
    id: `aud-${Date.now()}`,
    version,
    action: 'APPROVE_PUBLISH',
    actorEmail,
    reason,
    previousVersion: prevVersion,
    timestamp: store.activeConfig.updatedAt,
    snapshot: structuredClone(store.activeConfig),
  });
  return store.activeConfig;
}

export function validateCentralFareConfig(cfg: CentralFareConfig): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!cfg || typeof cfg !== 'object') {
    return { valid: false, errors: ['Configuration payload is missing.'] };
  }
  if (!Array.isArray(cfg.vehicleRates) || cfg.vehicleRates.length === 0) {
    errors.push('At least one vehicle rate must be configured.');
  } else {
    for (const v of cfg.vehicleRates) {
      if (!v.categoryKey) errors.push('Vehicle categoryKey is required.');
      if (!Number.isFinite(Number(v.perKmRate)) || Number(v.perKmRate) <= 0) {
        errors.push(`Vehicle ${v.label || v.categoryKey} perKmRate must be > 0.`);
      }
      if (!Number.isFinite(Number(v.roundTripMinKmPerDay)) || Number(v.roundTripMinKmPerDay) < 100) {
        errors.push(`Vehicle ${v.label || v.categoryKey} roundTripMinKmPerDay must be >= 100.`);
      }
    }
  }
  const matrices = [
    ['standardMatrix', cfg.standardMatrix],
    ['lowDemandMatrix', cfg.lowDemandMatrix],
  ] as const;
  for (const [name, m] of matrices) {
    if (!m) {
      errors.push(`${name} is required.`);
      continue;
    }
    for (const k of ['normal', 'weekend', 'festival', 'festivalWeekend'] as const) {
      const val = Number(m[k]);
      if (!Number.isFinite(val) || val < 0 || val > 300) {
        errors.push(`${name}.${k} must be between 0 and 300.`);
      }
    }
  }
  const gst = Number(cfg.taxAndPayment?.gstPercent);
  const adv = Number(cfg.taxAndPayment?.advancePercent);
  if (!Number.isFinite(gst) || gst < 0 || gst > 28) {
    errors.push('GST percent must be between 0 and 28.');
  }
  if (!Number.isFinite(adv) || adv <= 0 || adv > 100) {
    errors.push('Advance percent must be between 1 and 100.');
  }
  return { valid: errors.length === 0, errors };
}

export async function rollbackCentralFareConfigDb(
  targetVersion: string,
  actorEmail: string,
  reason = 'Rollback to previous published configuration',
): Promise<{ ok: boolean; activeConfig?: CentralFareConfig; error?: string } & PersistenceStatus> {
  const state = await loadCentralFareState();
  const targetEntry = state.auditHistory.find(
    (entry) => entry.version === targetVersion && entry.snapshot && entry.snapshot.vehicleRates?.length > 0,
  );
  if (!targetEntry) {
    return {
      ok: false,
      error: `Version ${targetVersion} not found in audit history.`,
      dbPersistent: state.dbPersistent,
      persistenceBlocker: state.persistenceBlocker,
    };
  }
  const prevSnapshot = structuredClone(state.activeConfig);
  const prevVersion = state.activeConfig.version;
  const restored: CentralFareConfig = {
    ...structuredClone(targetEntry.snapshot),
    version: `${targetVersion}-rb-${Date.now().toString().slice(-4)}`,
    status: 'active',
    updatedAt: new Date().toISOString(),
    updatedBy: actorEmail,
  };
  store.activeConfig = restored;
  store.draftConfig = null;
  store.auditHistory.unshift({
    id: `aud-${Date.now()}`,
    version: restored.version,
    action: 'ROLLBACK',
    actorEmail,
    reason: `${reason} (restored from ${targetVersion})`,
    previousVersion: prevVersion,
    timestamp: restored.updatedAt,
    snapshot: structuredClone(restored),
  });
  try {
    const admin = supabaseAdmin();
    const { error } = await admin.rpc('publish_central_fare_config', {
      p_version: restored.version,
      p_config_json: restored,
      p_actor_email: actorEmail,
      p_reason: `${reason} (restored from ${targetVersion})`,
      p_previous_version: prevVersion,
    });
    if (error) {
      const okFb = await saveFallbackConfig('active', restored, actorEmail, 'ROLLBACK', `${reason} (restored from ${targetVersion})`, prevVersion);
      if (okFb) {
        return { ok: true, activeConfig: restored, dbPersistent: true, persistenceBlocker: null };
      }
      if (process.env.ALLOW_MEMORY_FARE_FALLBACK !== 'true') {
        store.activeConfig = prevSnapshot;
      }
      return {
        ok: true,
        activeConfig: store.activeConfig,
        dbPersistent: false,
        persistenceBlocker: missingMigrationMessage(error),
      };
    }
    return { ok: true, activeConfig: restored, dbPersistent: true, persistenceBlocker: null };
  } catch (err) {
    if (process.env.ALLOW_MEMORY_FARE_FALLBACK !== 'true') {
      store.activeConfig = prevSnapshot;
    }
    return {
      ok: true,
      activeConfig: store.activeConfig,
      dbPersistent: false,
      persistenceBlocker: missingMigrationMessage(err),
    };
  }
}

export async function approveAndPublishCentralFareConfigDb(
  next: CentralFareConfig,
  actorEmail: string,
  reason = 'Approved and published',
): Promise<{ activeConfig: CentralFareConfig } & PersistenceStatus> {
  const prevSnapshot = structuredClone(store.activeConfig);
  const prevVersion = store.activeConfig.version;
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
      const okFb = await saveFallbackConfig('active', published, actorEmail, 'APPROVE_PUBLISH', reason, prevVersion);
      if (okFb) {
        return { activeConfig: published, dbPersistent: true, persistenceBlocker: null };
      }
      if (process.env.ALLOW_MEMORY_FARE_FALLBACK !== 'true') {
        store.activeConfig = prevSnapshot;
      }
      return {
        activeConfig: store.activeConfig,
        dbPersistent: false,
        persistenceBlocker: missingMigrationMessage(error),
      };
    }
    return { activeConfig: published, dbPersistent: true, persistenceBlocker: null };
  } catch (err) {
    if (process.env.ALLOW_MEMORY_FARE_FALLBACK !== 'true') {
      store.activeConfig = prevSnapshot;
    }
    return {
      activeConfig: store.activeConfig,
      dbPersistent: false,
      persistenceBlocker: missingMigrationMessage(err),
    };
  }
}

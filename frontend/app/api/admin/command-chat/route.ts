import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { parseAdminChatCommand } from '@/lib/admin/command-parser';
import {
  approveAndPublishCentralFareConfigDb,
  loadCentralFareState,
  saveDraftCentralFareConfigDb,
} from '@/lib/pricing/config-store';
import type { CentralFareConfig } from '@/lib/pricing/demand-surge';
import { supabaseAdmin } from '@/lib/supabase/admin';

const CHAT_ROLES = ['super_admin', 'admin'];
const executedRequestIds = new Set<string>();

function validateProposedConfig(cfg: CentralFareConfig): string | null {
  const matrices = [cfg.standardMatrix, cfg.lowDemandMatrix];
  for (const m of matrices) {
    if (!m) return 'Missing surge matrix.';
    for (const val of [m.normal, m.weekend, m.festival, m.festivalWeekend]) {
      if (!Number.isFinite(val) || val < 0 || val > 300) {
        return `Invalid surge percentage (${val}). Allowed range is 0% to 300%.`;
      }
    }
  }
  if (!cfg.taxAndPayment) return 'Missing taxAndPayment configuration.';
  if (!Number.isFinite(cfg.taxAndPayment.gstPercent) || cfg.taxAndPayment.gstPercent < 0 || cfg.taxAndPayment.gstPercent > 28) {
    return 'Invalid GST percentage (allowed 0% to 28%).';
  }
  if (
    !Number.isFinite(cfg.taxAndPayment.advancePercent) ||
    cfg.taxAndPayment.advancePercent < 0 ||
    cfg.taxAndPayment.advancePercent > 100
  ) {
    return 'Invalid advance percentage (allowed 0% to 100%).';
  }
  for (const vr of cfg.vehicleRates || []) {
    if (!Number.isFinite(vr.perKmRate) || vr.perKmRate < 5 || vr.perKmRate > 200) {
      return `Invalid per-km rate for ${vr.categoryKey} (allowed ₹5 to ₹200).`;
    }
  }
  return null;
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(CHAT_ROLES);
  if (!auth.ok) return auth.response;

  const body = (await req.json()) as {
    mode?: 'preview' | 'execute';
    message?: string;
    executionMode?: 'save_draft' | 'approve_publish' | 'rollback';
    proposedConfig?: CentralFareConfig;
    confirmed?: boolean;
    reason?: string;
    requestId?: string;
    expectedActiveVersion?: string;
  };

  const state = await loadCentralFareState();
  const isSuperAdmin = auth.roles.includes('super_admin');
  const actorEmail = auth.user.email || 'admin';

  if (body.mode !== 'execute') {
    const parsed = parseAdminChatCommand(
      body.message || '',
      state.activeConfig,
      state.auditHistory.length > 0,
    );
    return NextResponse.json({
      ok: true,
      mode: 'preview',
      canPublishLive: isSuperAdmin,
      activeVersion: state.activeConfig.version,
      dbPersistent: state.dbPersistent,
      parsed,
    });
  }

  // Explicit confirmation required before mutating any setting
  if (!body.confirmed) {
    return NextResponse.json(
      { ok: false, error: 'Explicit confirmation is required before executing changes.' },
      { status: 400 },
    );
  }

  // Duplicate execution & optimistic concurrency protection
  if (body.requestId) {
    if (executedRequestIds.has(body.requestId)) {
      return NextResponse.json(
        { ok: false, error: 'Duplicate execution blocked: this command was already executed.' },
        { status: 409 },
      );
    }
  }
  if (body.expectedActiveVersion && body.expectedActiveVersion !== state.activeConfig.version) {
    return NextResponse.json(
      {
        ok: false,
        error: `Configuration changed concurrently (expected v${body.expectedActiveVersion}, current is v${state.activeConfig.version}). Please preview again.`,
      },
      { status: 409 },
    );
  }

  const execMode = body.executionMode || 'save_draft';
  const reason = body.reason || body.message || `Admin Chat (${execMode})`;

  if ((execMode === 'approve_publish' || execMode === 'rollback') && !isSuperAdmin) {
    return NextResponse.json(
      {
        ok: false,
        error: 'RBAC denied: Only super_admin can approve, publish live, or rollback fare configurations.',
      },
      { status: 403 },
    );
  }

  let targetConfig: CentralFareConfig | null = body.proposedConfig ?? null;
  const previousSnapshot = state.activeConfig;

  if (execMode === 'rollback') {
    const priorEntry = state.auditHistory.find(
      (entry) => entry.snapshot && entry.snapshot.version !== state.activeConfig.version,
    );
    if (!priorEntry) {
      return NextResponse.json(
        { ok: false, error: 'No prior configuration snapshot found to rollback to.' },
        { status: 404 },
      );
    }
    targetConfig = structuredClone(priorEntry.snapshot);
  }

  if (!targetConfig) {
    return NextResponse.json({ ok: false, error: 'Missing proposedConfig payload.' }, { status: 400 });
  }

  const validationErr = validateProposedConfig(targetConfig);
  if (validationErr) {
    return NextResponse.json({ ok: false, error: validationErr }, { status: 400 });
  }

  if (body.requestId) {
    executedRequestIds.add(body.requestId);
    if (executedRequestIds.size > 200) {
      const first = executedRequestIds.values().next().value;
      if (first) executedRequestIds.delete(first);
    }
  }

  if (execMode === 'save_draft') {
    const saved = await saveDraftCentralFareConfigDb(targetConfig, actorEmail, reason);
    const verified = await loadCentralFareState();
    await recordAdminChatAudit(actorEmail, auth.user.id, 'ADMIN_CHAT_SAVE_DRAFT', previousSnapshot, saved.draftConfig);
    return NextResponse.json({
      ok: true,
      mode: 'execute',
      executionMode: 'save_draft',
      verified: verified.dbPersistent && Boolean(verified.draftConfig),
      dbPersistent: verified.dbPersistent,
      persistenceBlocker: verified.persistenceBlocker,
      activeVersion: verified.activeConfig.version,
      draftVersion: verified.draftConfig?.version || saved.draftConfig.version,
      rollbackConfig: previousSnapshot,
    });
  }

  const published = await approveAndPublishCentralFareConfigDb(targetConfig, actorEmail, reason);
  try {
    revalidatePath('/');
    revalidatePath('/cabs');
    revalidatePath('/routes');
  } catch {
    // Ignore outside Next request cache
  }

  const verified = await loadCentralFareState();
  await recordAdminChatAudit(
    actorEmail,
    auth.user.id,
    execMode === 'rollback' ? 'ADMIN_CHAT_ROLLBACK' : 'ADMIN_CHAT_PUBLISH_LIVE',
    previousSnapshot,
    verified.activeConfig,
  );

  return NextResponse.json({
    ok: true,
    mode: 'execute',
    executionMode: execMode,
    verified: verified.dbPersistent && verified.activeConfig.version === published.activeConfig.version,
    dbPersistent: verified.dbPersistent,
    persistenceBlocker: verified.persistenceBlocker,
    activeVersion: verified.activeConfig.version,
    lowDemandMatrix: verified.activeConfig.lowDemandMatrix,
    standardApproved: verified.activeConfig.standardApproved,
    rollbackConfig: previousSnapshot,
  });
}

async function recordAdminChatAudit(
  actorEmail: string,
  userId: string,
  action: string,
  oldConfig: CentralFareConfig,
  newConfig: CentralFareConfig,
) {
  try {
    const admin = supabaseAdmin();
    await admin.from('audit_logs').insert({
      user_id: userId,
      action,
      entity_name: 'fare_configurations',
      entity_id: newConfig.version,
      old_values: {
        version: oldConfig.version,
        lowDemandMatrix: oldConfig.lowDemandMatrix,
        standardApproved: oldConfig.standardApproved,
        taxAndPayment: oldConfig.taxAndPayment,
      },
      new_values: {
        actorEmail,
        version: newConfig.version,
        lowDemandMatrix: newConfig.lowDemandMatrix,
        standardApproved: newConfig.standardApproved,
        taxAndPayment: newConfig.taxAndPayment,
      },
    });
  } catch {
    // Do not fail command if secondary audit_logs insert is unavailable; pricing_audit_history is already atomic
  }
}

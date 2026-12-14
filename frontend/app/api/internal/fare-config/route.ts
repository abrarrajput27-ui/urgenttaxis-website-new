import { createHmac, timingSafeEqual } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import {
  approveAndPublishCentralFareConfigDb,
  loadCentralFareState,
  rollbackCentralFareConfigDb,
  saveDraftCentralFareConfigDb,
  validateCentralFareConfig,
} from '@/lib/pricing/config-store';
import { CentralFareConfig } from '@/lib/pricing/demand-surge';
import { calculateAuthoritativeFare } from '@/lib/pricing/master-fare-engine';

export const dynamic = 'force-dynamic';

function verifyInternalSignature(req: NextRequest, rawBody: string): boolean {
  const secret = process.env.WACRM_SSO_SECRET || '';
  if (!secret) return false;
  const ts = req.headers.get('x-wacrm-timestamp') || '';
  const sig = req.headers.get('x-wacrm-signature') || '';
  if (!ts || !sig) return false;
  const tsNum = Number(ts);
  if (!Number.isFinite(tsNum) || Math.abs(Date.now() - tsNum) > 5 * 60 * 1000) {
    return false;
  }
  const expected = createHmac('sha256', secret).update(`${ts}.${rawBody}`).digest('hex');
  try {
    const a = Buffer.from(expected, 'hex');
    const b = Buffer.from(sig, 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function invalidateFareCaches() {
  try {
    revalidatePath('/');
    revalidatePath('/cabs');
    revalidatePath('/routes');
    revalidatePath('/tour-packages');
    revalidatePath('/checkout');
  } catch {
    // Ignore outside Next request cache
  }
}

export async function GET(req: NextRequest) {
  if (!verifyInternalSignature(req, '')) {
    return NextResponse.json({ ok: false, error: 'Unauthorized internal request' }, { status: 401 });
  }
  const state = await loadCentralFareState();
  return NextResponse.json(
    { ok: true, ...state },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } },
  );
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  if (!verifyInternalSignature(req, rawBody)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized internal request' }, { status: 401 });
  }

  const body = JSON.parse(rawBody || '{}') as {
    action?: 'simulate' | 'save_draft' | 'approve_publish' | 'rollback';
    actorEmail?: string;
    reason?: string;
    targetVersion?: string;
    config?: CentralFareConfig;
    simulation?: {
      serviceType: 'one_way' | 'round_trip' | 'local_rental' | 'airport_transfer' | 'railway_transfer';
      categoryId: string;
      pickupLocation: string;
      dropLocation: string;
      pickupDateTime?: string;
      actualDistanceKm?: number;
      numberOfDays?: number;
      packageId?: string;
      discountAmount?: number;
      repositioningPremium?: number;
    };
  };

  const actor = body.actorEmail || 'wacrm-admin';

  if (body.action === 'simulate' && body.simulation) {
    const state = await loadCentralFareState();
    const cfg = body.config ?? state.draftConfig ?? state.activeConfig;
    const sim = body.simulation;
    const result = calculateAuthoritativeFare({
      serviceType: sim.serviceType || 'one_way',
      categoryId: sim.categoryId || 'sedan',
      origin: sim.pickupLocation,
      destination: sim.dropLocation,
      pickupAddress: sim.pickupLocation,
      dropAddress: sim.dropLocation,
      pickupDateTime: sim.pickupDateTime,
      actualDistanceKm: sim.actualDistanceKm,
      numberOfDays: sim.numberOfDays,
      packageId: sim.packageId,
      discountAmount: sim.discountAmount,
      repositioningPremium: sim.repositioningPremium,
      centralConfig: cfg,
    });
    return NextResponse.json(
      {
        ok: result.ok,
        error: result.error,
        simulationResult: result,
        dbPersistent: state.dbPersistent,
        persistenceBlocker: state.persistenceBlocker,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } },
    );
  }

  if (body.action === 'rollback') {
    if (!body.targetVersion) {
      return NextResponse.json({ ok: false, error: 'targetVersion is required for rollback.' }, { status: 400 });
    }
    const res = await rollbackCentralFareConfigDb(
      body.targetVersion,
      actor,
      body.reason || 'Rollback from WACRM Main Admin',
    );
    if (!res.ok) {
      return NextResponse.json({ ok: false, error: res.error }, { status: 404 });
    }
    if (!res.dbPersistent && process.env.ALLOW_MEMORY_FARE_FALLBACK !== 'true') {
      return NextResponse.json(
        { ok: false, error: res.persistenceBlocker || 'Rollback failed to persist to database.' },
        { status: 500 },
      );
    }
    invalidateFareCaches();
    const state = await loadCentralFareState();
    return NextResponse.json({ ok: true, ...state });
  }

  if (!body.config) {
    return NextResponse.json({ ok: false, error: 'Missing config payload.' }, { status: 400 });
  }

  const validation = validateCentralFareConfig(body.config);
  if (!validation.valid) {
    return NextResponse.json(
      { ok: false, error: validation.errors.join(' ') },
      { status: 400 },
    );
  }

  if (body.action === 'approve_publish') {
    const res = await approveAndPublishCentralFareConfigDb(
      body.config,
      actor,
      body.reason || 'Published from WACRM Main Admin Fare Management',
    );
    if (!res.dbPersistent && process.env.ALLOW_MEMORY_FARE_FALLBACK !== 'true') {
      return NextResponse.json(
        { ok: false, error: res.persistenceBlocker || 'Publish failed to persist to database.' },
        { status: 500 },
      );
    }
    invalidateFareCaches();
    const state = await loadCentralFareState();
    return NextResponse.json({
      ok: true,
      activeConfig: res.activeConfig,
      dbPersistent: res.dbPersistent,
      persistenceBlocker: res.persistenceBlocker,
      auditHistory: state.auditHistory,
    });
  }

  const res = await saveDraftCentralFareConfigDb(
    body.config,
    actor,
    body.reason || 'Saved draft from WACRM Main Admin Fare Management',
  );
  const state = await loadCentralFareState();
  return NextResponse.json({
    ok: true,
    draftConfig: res.draftConfig,
    dbPersistent: res.dbPersistent,
    persistenceBlocker: res.persistenceBlocker,
    auditHistory: state.auditHistory,
  });
}

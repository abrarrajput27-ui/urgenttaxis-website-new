import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import {
  approveAndPublishCentralFareConfigDb,
  getFareConfigAuditHistory,
  loadCentralFareState,
  rollbackCentralFareConfigDb,
  saveDraftCentralFareConfigDb,
  validateCentralFareConfig,
} from '@/lib/pricing/config-store';
import {
  calculateTaxAndPaymentBreakdown,
  CentralFareConfig,
  evaluateDemandSurge,
} from '@/lib/pricing/demand-surge';
import { calculateAuthoritativeFare } from '@/lib/pricing/master-fare-engine';

const READ_ROLES = ['super_admin', 'admin', 'booking_manager', 'finance', 'dispatcher'];
const WRITE_ROLES = ['super_admin', 'admin'];

export async function GET() {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const state = await loadCentralFareState();
  return NextResponse.json(
    {
      ok: true,
      ...state,
    },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } },
  );
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const body = (await req.json()) as {
    action?: 'simulate' | 'save_draft' | 'approve_publish' | 'rollback';
    config?: CentralFareConfig;
    reason?: string;
    targetVersion?: string;
    simulation?: {
      serviceType?: 'one_way' | 'round_trip' | 'local_rental' | 'airport_transfer' | 'railway_transfer';
      categoryId?: string;
      baseFare: number;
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

  if (body.action === 'simulate' && body.simulation) {
    const state = await loadCentralFareState();
    const cfg = body.config ?? state.draftConfig ?? state.activeConfig;
    const sim = body.simulation;
    if (sim.serviceType && sim.categoryId) {
      const auth = calculateAuthoritativeFare({
        serviceType: sim.serviceType,
        categoryId: sim.categoryId,
        origin: sim.pickupLocation || 'Delhi NCR',
        destination: sim.dropLocation || 'Jaipur',
        pickupAddress: sim.pickupLocation || 'Delhi NCR',
        dropAddress: sim.dropLocation || 'Jaipur',
        pickupDateTime: sim.pickupDateTime,
        actualDistanceKm: sim.actualDistanceKm,
        numberOfDays: sim.numberOfDays,
        packageId: sim.packageId,
        discountAmount: Number(sim.discountAmount || 0),
        repositioningPremium: Number(sim.repositioningPremium || 0),
        centralConfig: cfg,
      });
      return NextResponse.json({
        ok: auth.ok,
        error: auth.error,
        authoritative: auth,
        surge: auth.demandSurge,
        breakdown: auth.taxBreakdown,
        dbPersistent: state.dbPersistent,
        persistenceBlocker: state.persistenceBlocker,
      });
    }
    const surge = evaluateDemandSurge({
      baseFare: Number(sim.baseFare || 0),
      pickupLocation: sim.pickupLocation || '',
      dropLocation: sim.dropLocation || '',
      pickupDateTime: sim.pickupDateTime,
      repositioningPremium: Number(sim.repositioningPremium || 0),
      config: cfg,
    });
    const breakdown = calculateTaxAndPaymentBreakdown({
      regularFare: surge.regularFare,
      discountAmount: Number(sim.discountAmount || 0),
      gstPercent: cfg.taxAndPayment.gstPercent,
      advancePercent: cfg.taxAndPayment.advancePercent,
    });
    return NextResponse.json({
      ok: true,
      surge,
      breakdown,
      dbPersistent: state.dbPersistent,
      persistenceBlocker: state.persistenceBlocker,
    });
  }

  const actor = auth.user.email || 'admin';
  if (body.action === 'rollback') {
    if (!auth.roles.includes('super_admin')) {
      return NextResponse.json(
        { ok: false, error: 'Only super_admin can rollback fare configurations.' },
        { status: 403 },
      );
    }
    if (!body.targetVersion) {
      return NextResponse.json({ ok: false, error: 'targetVersion is required for rollback.' }, { status: 400 });
    }
    const res = await rollbackCentralFareConfigDb(
      body.targetVersion,
      actor,
      body.reason || 'Rollback from Website Main Admin Fare Management',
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
    try {
      revalidatePath('/');
      revalidatePath('/cabs');
      revalidatePath('/routes');
      revalidatePath('/tour-packages');
      revalidatePath('/checkout');
    } catch {
      // Ignore revalidation errors outside Next request cache
    }
    const updated = await loadCentralFareState();
    return NextResponse.json({
      ok: true,
      activeConfig: res.activeConfig,
      dbPersistent: res.dbPersistent,
      persistenceBlocker: res.persistenceBlocker,
      auditHistory: updated.auditHistory,
    });
  }

  if (!body.config) {
    return NextResponse.json({ ok: false, error: 'Missing config payload' }, { status: 400 });
  }

  const validation = validateCentralFareConfig(body.config);
  if (!validation.valid) {
    return NextResponse.json(
      { ok: false, error: validation.errors.join(' ') },
      { status: 400 },
    );
  }

  if (body.action === 'approve_publish') {
    if (!auth.roles.includes('super_admin')) {
      return NextResponse.json(
        { ok: false, error: 'Only super_admin can approve and publish fare configurations.' },
        { status: 403 },
      );
    }
    const res = await approveAndPublishCentralFareConfigDb(
      body.config,
      actor,
      body.reason || 'Approved & published from Admin Fare Management',
    );
    if (!res.dbPersistent && process.env.ALLOW_MEMORY_FARE_FALLBACK !== 'true') {
      return NextResponse.json(
        { ok: false, error: res.persistenceBlocker || 'Publish failed to persist to database.' },
        { status: 500 },
      );
    }
    try {
      revalidatePath('/');
      revalidatePath('/cabs');
      revalidatePath('/routes');
      revalidatePath('/tour-packages');
      revalidatePath('/checkout');
    } catch {
      // Ignore revalidation errors outside Next request cache
    }
    return NextResponse.json({
      ok: true,
      activeConfig: res.activeConfig,
      dbPersistent: res.dbPersistent,
      persistenceBlocker: res.persistenceBlocker,
      auditHistory: getFareConfigAuditHistory().slice(0, 25),
    });
  }

  const res = await saveDraftCentralFareConfigDb(
    body.config,
    actor,
    body.reason || 'Saved draft from Admin Fare Management',
  );
  return NextResponse.json({
    ok: true,
    draftConfig: res.draftConfig,
    dbPersistent: res.dbPersistent,
    persistenceBlocker: res.persistenceBlocker,
    auditHistory: getFareConfigAuditHistory().slice(0, 25),
  });
}

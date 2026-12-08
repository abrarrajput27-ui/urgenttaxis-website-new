import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import {
  approveAndPublishCentralFareConfigDb,
  getFareConfigAuditHistory,
  loadCentralFareState,
  saveDraftCentralFareConfigDb,
} from '@/lib/pricing/config-store';
import {
  calculateTaxAndPaymentBreakdown,
  CentralFareConfig,
  evaluateDemandSurge,
} from '@/lib/pricing/demand-surge';

const READ_ROLES = ['super_admin', 'admin', 'booking_manager', 'finance', 'dispatcher'];
const WRITE_ROLES = ['super_admin', 'admin'];

export async function GET() {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const state = await loadCentralFareState();
  return NextResponse.json({
    ok: true,
    ...state,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const body = (await req.json()) as {
    action?: 'simulate' | 'save_draft' | 'approve_publish';
    config?: CentralFareConfig;
    reason?: string;
    simulation?: {
      baseFare: number;
      pickupLocation: string;
      dropLocation: string;
      pickupDateTime?: string;
      discountAmount?: number;
      repositioningPremium?: number;
    };
  };

  if (body.action === 'simulate' && body.simulation) {
    const state = await loadCentralFareState();
    const cfg = body.config ?? state.draftConfig ?? state.activeConfig;
    const surge = evaluateDemandSurge({
      baseFare: Number(body.simulation.baseFare || 0),
      pickupLocation: body.simulation.pickupLocation || '',
      dropLocation: body.simulation.dropLocation || '',
      pickupDateTime: body.simulation.pickupDateTime,
      repositioningPremium: Number(body.simulation.repositioningPremium || 0),
      config: cfg,
    });
    const breakdown = calculateTaxAndPaymentBreakdown({
      regularFare: surge.regularFare,
      discountAmount: Number(body.simulation.discountAmount || 0),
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

  if (!body.config) {
    return NextResponse.json({ ok: false, error: 'Missing config payload' }, { status: 400 });
  }

  const actor = auth.user.email || 'admin';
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
    try {
      revalidatePath('/');
      revalidatePath('/cabs');
      revalidatePath('/routes');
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

import { NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { generateSequentialBookingRef } from '@/lib/bookings/reference';

export const dynamic = 'force-dynamic';

const ADMIN_ROLES = ['super_admin', 'admin'];

/**
 * Safely renames legacy UT-CRM-* and UT-QT-* booking references to
 * sequential date-of-generation IDs: UT-{OW|RT|AT|LR}-YYYYMMDD-NNN (IST).
 * Uses service_role (allowed by migration 043_allow_service_role_booking_transition.sql)
 * after verifying super_admin/admin via requireAdminRoles().
 */
export async function POST() {
  const auth = await requireAdminRoles(ADMIN_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const adminDb = supabaseAdmin();
    const { data: rows, error } = await adminDb
      .from('bookings')
      .select('id, booking_reference, trip_type, created_at')
      .or('booking_reference.ilike.UT-CRM-%,booking_reference.ilike.UT-QT-%')
      .order('created_at', { ascending: true });

    if (error) {
      return NextResponse.json({ success: false, message: error.message }, { status: 500 });
    }

    const renamed: Array<{ id: string; from: string; to: string }> = [];
    const failed: Array<{ id: string; from: string; error: string }> = [];
    for (const row of rows || []) {
      const oldRef = String(row.booking_reference || '').trim();
      const newRef = await generateSequentialBookingRef(adminDb, row.trip_type || 'one_way', row.created_at);
      const { error: uErr } = await adminDb
        .from('bookings')
        .update({ booking_reference: newRef })
        .eq('id', row.id);
      if (uErr) {
        failed.push({ id: row.id, from: oldRef, error: uErr.message });
        continue;
      }

      // Sync any quotation pointing to this booking by id OR old reference
      const [{ data: byId }, { data: byRef }] = await Promise.all([
        adminDb
          .from('quotations')
          .select('id, breakdown_json')
          .filter('breakdown_json->>converted_booking_id', 'eq', row.id),
        oldRef
          ? adminDb
              .from('quotations')
              .select('id, breakdown_json')
              .filter('breakdown_json->>converted_booking_reference', 'eq', oldRef)
          : Promise.resolve({ data: [] as any[] }),
      ]);
      const seenQt = new Set<string>();
      for (const qRow of [...(byId || []), ...(byRef || [])]) {
        if (!qRow?.id || seenQt.has(qRow.id)) continue;
        seenQt.add(qRow.id);
        const qBd = typeof qRow.breakdown_json === 'object' && qRow.breakdown_json ? qRow.breakdown_json : {};
        await adminDb
          .from('quotations')
          .update({ breakdown_json: { ...qBd, converted_booking_reference: newRef } })
          .eq('id', qRow.id);
      }

      renamed.push({ id: row.id, from: oldRef, to: newRef });
    }

    return NextResponse.json({
      success: failed.length === 0,
      count: renamed.length,
      renamed,
      failed,
    });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Server error' }, { status: 500 });
  }
}

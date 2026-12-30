import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';

const READ_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher', 'support'];
const WRITE_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher', 'support'];
const CAT = 'booking_review_meta';

export async function GET() {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = supabaseAdmin();
  const { data, error } = await supabase
    .from('crm_master_options')
    .select('normalized_value, metadata, updated_at')
    .eq('category', CAT);

  if (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }

  const reviews: Record<string, any> = {};
  (data || []).forEach((r: any) => {
    reviews[String(r.normalized_value)] = {
      ...(r.metadata || {}),
      updated_at: r.updated_at,
    };
  });

  return NextResponse.json({ success: true, reviews });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const bookingId = String(body.booking_id || '').trim();
    if (!bookingId) {
      return NextResponse.json({ success: false, message: 'booking_id is required.' }, { status: 400 });
    }

    const status = String(body.review_status || 'pending').trim();
    const ratingRaw = body.rating !== undefined && body.rating !== '' ? Number(body.rating) : null;
    const rating = ratingRaw !== null && Number.isFinite(ratingRaw) ? Math.min(5, Math.max(1, Math.round(ratingRaw))) : null;

    const meta = {
      booking_id: bookingId,
      review_status: status, // pending | requested | received | followup_due
      rating,
      feedback: String(body.feedback || '').trim(),
      followup_date: String(body.followup_date || '').trim(),
      requested_at: status === 'requested' ? new Date().toISOString() : (body.requested_at || ''),
      received_at: status === 'received' ? new Date().toISOString() : (body.received_at || ''),
      updated_by: auth.user?.email || 'admin',
      updated_at: new Date().toISOString(),
    };

    const supabase = supabaseAdmin();
    const { error } = await supabase.from('crm_master_options').upsert(
      {
        category: CAT,
        value: bookingId,
        normalized_value: bookingId,
        metadata: meta,
      },
      { onConflict: 'category,normalized_value' }
    );

    if (error) {
      return NextResponse.json({ success: false, message: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, review: meta });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Failed' }, { status: 500 });
  }
}

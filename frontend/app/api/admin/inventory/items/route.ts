import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';

const READ_ROLES = ['super_admin', 'admin', 'finance', 'fleet_manager', 'booking_manager'];
const WRITE_ROLES = ['super_admin', 'admin', 'fleet_manager'];

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = supabaseAdmin();
  const category = req.nextUrl.searchParams.get('category') || '';
  const queryStr = (req.nextUrl.searchParams.get('query') || '').trim();

  let q = supabase.from('inventory_items').select('*').order('created_at', { ascending: false }).limit(200);
  if (category) q = q.eq('category', category);
  if (queryStr) q = q.or(`item_name.ilike.%${queryStr}%,sku.ilike.%${queryStr}%`);

  const { data, error } = await q;
  if (error) {
    return NextResponse.json({ success: false, message: error.message, setupRequired: true }, { status: 200 });
  }
  return NextResponse.json({ success: true, items: data || [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const itemName = String(body.item_name || '').trim();
    const sku = String(body.sku || '').trim().toUpperCase();
    const category = String(body.category || 'General Goods').trim();

    if (!itemName || !sku) {
      return NextResponse.json({ success: false, message: 'Item name and SKU are required' }, { status: 400 });
    }

    const supabase = supabaseAdmin();
    const { data, error } = await supabase
      .from('inventory_items')
      .insert({
        item_name: itemName,
        sku,
        category,
        brand: body.brand ? String(body.brand).trim() : null,
        unit: String(body.unit || 'Pieces'),
        purchase_cost: Number(body.purchase_cost || 0),
        selling_price: Number(body.selling_price || 0),
        gst_rate: Number(body.gst_rate || 0),
        opening_stock: Number(body.opening_stock || 0),
        minimum_stock: Number(body.minimum_stock || 0),
        reorder_level: Number(body.reorder_level || 0),
        storage_location: String(body.storage_location || 'Main Store'),
        created_by: auth.user?.id || null,
      })
      .select('*')
      .single();

    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
    return NextResponse.json({ success: true, item: data });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Failed' }, { status: 500 });
  }
}

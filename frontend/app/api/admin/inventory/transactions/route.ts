import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { computeStockValuation, StockMovementType } from '@/lib/inventory/stock-engine';

const READ_ROLES = ['super_admin', 'admin', 'finance', 'fleet_manager'];
const WRITE_ROLES = ['super_admin', 'admin', 'fleet_manager'];

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = supabaseAdmin();
  const itemId = req.nextUrl.searchParams.get('item_id') || '';

  let q = supabase
    .from('inventory_stock_transactions')
    .select('*, inventory_items(id, item_name, sku, unit)')
    .order('created_at', { ascending: false })
    .limit(200);
  if (itemId) q = q.eq('item_id', itemId);

  const { data, error } = await q;
  if (error) {
    return NextResponse.json({ success: false, message: error.message, setupRequired: true }, { status: 200 });
  }
  return NextResponse.json({ success: true, transactions: data || [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const itemId = String(body.item_id || '').trim();
    const movementType = String(body.movement_type || 'stock_in') as StockMovementType;
    const quantity = Number(body.quantity || 0);
    const unitCost = Number(body.unit_cost || 0);

    if (!itemId || !Number.isFinite(quantity) || quantity <= 0) {
      return NextResponse.json({ success: false, message: 'Valid item_id and positive quantity are required' }, { status: 400 });
    }

    const supabase = supabaseAdmin();
    const { data: existingTxs } = await supabase
      .from('inventory_stock_transactions')
      .select('id, movement_type, quantity, unit_cost, reference_number')
      .eq('item_id', itemId);

    try {
      computeStockValuation([
        ...(existingTxs || []),
        { id: 'pending', movement_type: movementType, quantity, unit_cost: unitCost, reference_number: body.reference_number || null },
      ]);
    } catch (stockErr: unknown) {
      return NextResponse.json(
        { success: false, message: stockErr instanceof Error ? stockErr.message : 'Insufficient stock' },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from('inventory_stock_transactions')
      .insert({
        item_id: itemId,
        movement_type: movementType,
        quantity,
        unit_cost: unitCost,
        location: String(body.location || 'Main Store'),
        reference_number: body.reference_number ? String(body.reference_number) : null,
        notes: body.notes ? String(body.notes) : null,
        created_by: auth.user?.id || null,
      })
      .select('*')
      .single();

    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
    return NextResponse.json({ success: true, transaction: data });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Failed' }, { status: 500 });
  }
}

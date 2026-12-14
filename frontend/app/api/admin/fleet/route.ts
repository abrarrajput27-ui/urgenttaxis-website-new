import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';
import { assertEnvironmentWriteAllowed } from '@/lib/env/data-environment';

const READ_ROLES = ['super_admin', 'admin', 'booking_manager', 'fleet_manager', 'dispatcher', 'finance'];
const WRITE_ROLES = ['super_admin', 'admin', 'booking_manager', 'fleet_manager'];

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const sp = req.nextUrl.searchParams;
  const queryStr = (sp.get('query') || '').trim().toLowerCase();
  const status = (sp.get('status') || '').trim();
  const ownership = (sp.get('ownership') || '').trim();

  let q = supabase
    .from('actual_fleet')
    .select(`
      id, variant_id, registration_number, chassis_number, vendor_id, default_driver_id, status, is_active, created_at, updated_at,
      vehicle_variants ( id, variant_name, fuel_type, vehicle_models ( id, brand_name, model_name, vehicle_categories ( id, name ) ) ),
      vendors ( id, company_name, phone ),
      drivers ( id, full_name, phone ),
      vehicle_documents ( id, document_type, file_url, expiry_date, is_verified, created_at )
    `)
    .order('created_at', { ascending: false });

  if (status) q = q.eq('status', status);
  if (ownership === 'company') q = q.is('vendor_id', null);
  if (ownership === 'vendor') q = q.not('vendor_id', 'is', null);

  const { data, error } = await q;
  if (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }

  let vehicles = data || [];
  if (queryStr) {
    vehicles = vehicles.filter((v: any) => {
      const reg = (v.registration_number || '').toLowerCase();
      const chassis = (v.chassis_number || '').toLowerCase();
      const vendor = (v.vendors?.company_name || '').toLowerCase();
      const model = (v.vehicle_variants?.vehicle_models?.model_name || '').toLowerCase();
      const brand = (v.vehicle_variants?.vehicle_models?.brand_name || '').toLowerCase();
      return (
        reg.includes(queryStr) ||
        chassis.includes(queryStr) ||
        vendor.includes(queryStr) ||
        model.includes(queryStr) ||
        brand.includes(queryStr)
      );
    });
  }

  return NextResponse.json({ success: true, vehicles });
}

export async function POST(req: NextRequest) {
  assertEnvironmentWriteAllowed();
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 });
  }

  if (body.action === 'add_document') {
    const fleetId = String(body.fleet_id || '').trim();
    const docType = String(body.document_type || '').trim().toUpperCase();
    const fileUrl = String(body.file_url || '').trim();
    const expiryDate = body.expiry_date ? String(body.expiry_date).trim() : null;

    if (!fleetId || !docType || !fileUrl) {
      return NextResponse.json(
        { success: false, message: 'fleet_id, document_type, and file_url are required' },
        { status: 400 }
      );
    }

    const { data: doc, error } = await supabase
      .from('vehicle_documents')
      .insert({
        fleet_id: fleetId,
        document_type: docType,
        file_url: fileUrl,
        expiry_date: expiryDate,
        is_verified: Boolean(body.is_verified),
      })
      .select()
      .single();

    if (error || !doc) {
      return NextResponse.json({ success: false, message: error?.message || 'Failed to add document' }, { status: 400 });
    }

    await supabase.from('audit_logs').insert({
      user_id: auth.user.id,
      action: 'ADD_VEHICLE_DOCUMENT',
      entity_name: 'vehicle_documents',
      entity_id: doc.id,
      new_values: { fleet_id: fleetId, document_type: docType, expiry_date: expiryDate },
    });

    return NextResponse.json({ success: true, document: doc }, { status: 201 });
  }

  const variantId = String(body.variant_id || '').trim();
  if (!variantId) {
    return NextResponse.json({ success: false, message: 'variant_id is required' }, { status: 400 });
  }

  const regNumber = body.registration_number ? String(body.registration_number).trim().toUpperCase() : null;
  const chassisNumber = body.chassis_number ? String(body.chassis_number).trim() : null;
  const vendorId = body.vendor_id ? String(body.vendor_id).trim() : null;
  const defaultDriverId = body.default_driver_id ? String(body.default_driver_id).trim() : null;
  const status = String(body.status || 'available');

  if (regNumber) {
    const { data: existingReg } = await supabase
      .from('actual_fleet')
      .select('id, registration_number')
      .eq('registration_number', regNumber)
      .maybeSingle();
    if (existingReg) {
      return NextResponse.json(
        { success: false, message: `Vehicle ${regNumber} is already registered in the fleet` },
        { status: 409 }
      );
    }
  }

  if (defaultDriverId) {
    const { data: assignedVehicle } = await supabase
      .from('actual_fleet')
      .select('id, registration_number')
      .eq('default_driver_id', defaultDriverId)
      .eq('is_active', true)
      .maybeSingle();
    if (assignedVehicle) {
      return NextResponse.json(
        {
          success: false,
          message: `Driver is already assigned to vehicle ${assignedVehicle.registration_number || assignedVehicle.id}`,
        },
        { status: 409 }
      );
    }
  }

  const { data: vehicle, error } = await supabase
    .from('actual_fleet')
    .insert({
      variant_id: variantId,
      registration_number: regNumber,
      chassis_number: chassisNumber,
      vendor_id: vendorId,
      default_driver_id: defaultDriverId,
      status,
      is_active: body.is_active !== false,
    })
    .select(`
      *,
      vehicle_variants ( id, variant_name, fuel_type, vehicle_models ( id, brand_name, model_name, vehicle_categories ( id, name ) ) ),
      vendors ( id, company_name, phone ),
      drivers ( id, full_name, phone ),
      vehicle_documents ( id, document_type, file_url, expiry_date, is_verified, created_at )
    `)
    .single();

  if (error || !vehicle) {
    return NextResponse.json({ success: false, message: error?.message || 'Failed to create vehicle' }, { status: 400 });
  }

  await supabase.from('audit_logs').insert({
    user_id: auth.user.id,
    action: 'CREATE_FLEET_VEHICLE',
    entity_name: 'actual_fleet',
    entity_id: vehicle.id,
    new_values: { registration_number: regNumber, vendor_id: vendorId, status },
  });

  return NextResponse.json({ success: true, vehicle }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  assertEnvironmentWriteAllowed();
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 });
  }

  if (body.action === 'verify_document') {
    const docId = String(body.document_id || '').trim();
    if (!docId) {
      return NextResponse.json({ success: false, message: 'document_id is required' }, { status: 400 });
    }
    const { data: doc, error } = await supabase
      .from('vehicle_documents')
      .update({ is_verified: Boolean(body.is_verified), updated_at: new Date().toISOString() })
      .eq('id', docId)
      .select()
      .single();

    if (error || !doc) {
      return NextResponse.json({ success: false, message: error?.message || 'Document update failed' }, { status: 400 });
    }

    await supabase.from('audit_logs').insert({
      user_id: auth.user.id,
      action: 'VERIFY_VEHICLE_DOCUMENT',
      entity_name: 'vehicle_documents',
      entity_id: doc.id,
      new_values: { is_verified: doc.is_verified },
    });

    return NextResponse.json({ success: true, document: doc });
  }

  const id = String(body.id || '').trim();
  if (!id) {
    return NextResponse.json({ success: false, message: 'Vehicle id is required' }, { status: 400 });
  }

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (body.variant_id !== undefined) updates.variant_id = body.variant_id;
  if (body.registration_number !== undefined) {
    updates.registration_number = body.registration_number
      ? String(body.registration_number).trim().toUpperCase()
      : null;
  }
  if (body.chassis_number !== undefined) {
    updates.chassis_number = body.chassis_number ? String(body.chassis_number).trim() : null;
  }
  if (body.vendor_id !== undefined) updates.vendor_id = body.vendor_id || null;
  if (body.default_driver_id !== undefined) updates.default_driver_id = body.default_driver_id || null;
  if (body.status !== undefined) updates.status = body.status;
  if (body.is_active !== undefined) updates.is_active = Boolean(body.is_active);

  const { data: vehicle, error } = await supabase
    .from('actual_fleet')
    .update(updates)
    .eq('id', id)
    .select(`
      *,
      vehicle_variants ( id, variant_name, fuel_type, vehicle_models ( id, brand_name, model_name, vehicle_categories ( id, name ) ) ),
      vendors ( id, company_name, phone ),
      drivers ( id, full_name, phone ),
      vehicle_documents ( id, document_type, file_url, expiry_date, is_verified, created_at )
    `)
    .single();

  if (error || !vehicle) {
    return NextResponse.json({ success: false, message: error?.message || 'Failed to update vehicle' }, { status: 400 });
  }

  await supabase.from('audit_logs').insert({
    user_id: auth.user.id,
    action: 'UPDATE_FLEET_VEHICLE',
    entity_name: 'actual_fleet',
    entity_id: vehicle.id,
    new_values: updates,
  });

  return NextResponse.json({ success: true, vehicle });
}

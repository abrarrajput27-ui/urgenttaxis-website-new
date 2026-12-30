import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { assertEnvironmentWriteAllowed } from '@/lib/env/data-environment';

const READ_ROLES = ['super_admin', 'admin', 'booking_manager', 'fleet_manager', 'dispatcher', 'finance'];
const WRITE_ROLES = ['super_admin', 'admin', 'booking_manager', 'fleet_manager'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sanitizeUuid(raw: unknown): string | null {
  const s = String(raw || '').trim();
  if (!s || s === 'other_vendor' || !UUID_RE.test(s)) return null;
  return s;
}

async function resolveVariantForBrandModel(
  supabase: any,
  brandName: string,
  modelName: string,
  fallbackVariantId: string | null,
  requestedFuelType?: string | null
): Promise<string | null> {
  const brand = brandName.trim();
  const model = modelName.trim();
  if (!brand || !model) return fallbackVariantId;

  // 1. Try existing model (case-insensitive)
  const { data: existingModels } = await supabase
    .from('vehicle_models')
    .select('id, brand_name, model_name, category_id')
    .ilike('brand_name', brand)
    .ilike('model_name', model)
    .limit(1);

  let targetModelId: string | null = existingModels?.[0]?.id || null;
  let fallbackFuel = 'CNG';
  let fallbackCategoryId: string | null = existingModels?.[0]?.category_id || null;

  if (fallbackVariantId && UUID_RE.test(fallbackVariantId)) {
    const { data: fbVar } = await supabase
      .from('vehicle_variants')
      .select('id, fuel_type, vehicle_models ( category_id )')
      .eq('id', fallbackVariantId)
      .maybeSingle();
    if (fbVar?.fuel_type) fallbackFuel = fbVar.fuel_type;
    if (!fallbackCategoryId && fbVar?.vehicle_models?.category_id) {
      fallbackCategoryId = fbVar.vehicle_models.category_id;
    }
  }

  // 2. Create model if not found
  if (!targetModelId) {
    if (!fallbackCategoryId) {
      const { data: cats } = await supabase
        .from('vehicle_categories')
        .select('id')
        .order('created_at', { ascending: true })
        .limit(1);
      fallbackCategoryId = cats?.[0]?.id || null;
    }
    if (!fallbackCategoryId) return fallbackVariantId;
    const slug = `${brand}-${model}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 110) || `model-${Date.now()}`;
    const { data: createdModel, error: mErr } = await supabase
      .from('vehicle_models')
      .insert({
        brand_name: brand,
        model_name: model,
        category_id: fallbackCategoryId,
        slug,
        is_active: true,
      })
      .select('id')
      .single();
    if (mErr || !createdModel) {
      throw new Error(`Could not create vehicle model "${brand} ${model}": ${mErr?.message || 'unknown error'}`);
    }
    targetModelId = createdModel.id;
  }

  // 3. Find existing variant for that model (prefer exact requested fuel type!)
  const desiredFuel = String(requestedFuelType || '').trim();
  if (desiredFuel) {
    // Use exact .eq() because vehicle_variants.fuel_type is a Postgres ENUM (ilike fails on enums!)
    const { data: fuelVars } = await supabase
      .from('vehicle_variants')
      .select('id, fuel_type')
      .eq('model_id', targetModelId)
      .eq('fuel_type', desiredFuel)
      .limit(1);
    if (fuelVars?.[0]?.id) return fuelVars[0].id;

    // Create a dedicated variant for this model + fuel type so we never mutate other vehicles
    const { data: createdFuelVar, error: fvErr } = await supabase
      .from('vehicle_variants')
      .insert({
        model_id: targetModelId,
        variant_name: `${brand} ${model} (${desiredFuel})`,
        fuel_type: desiredFuel,
        is_active: true,
      })
      .select('id')
      .single();
    if (!fvErr && createdFuelVar?.id) return createdFuelVar.id;
    throw new Error(
      `Could not save fuel type "${desiredFuel}" for "${brand} ${model}": ${fvErr?.message || 'unknown enum/DB error'}`
    );
  }

  const { data: existingVars } = await supabase
    .from('vehicle_variants')
    .select('id')
    .eq('model_id', targetModelId)
    .limit(1);
  if (existingVars?.[0]?.id) return existingVars[0].id;

  // 4. Create default variant for that model
  const { data: createdVar, error: vErr } = await supabase
    .from('vehicle_variants')
    .insert({
      model_id: targetModelId,
      variant_name: `${brand} ${model}`,
      fuel_type: desiredFuel || fallbackFuel || 'CNG',
      is_active: true,
    })
    .select('id')
    .single();
  if (vErr || !createdVar) {
    throw new Error(`Could not create vehicle variant "${brand} ${model}": ${vErr?.message || 'unknown error'}`);
  }
  return createdVar.id;
}

async function upsertUploadedVehicleDocs(
  supabase: any,
  fleetId: string,
  uploadedDocs: unknown
) {
  if (!Array.isArray(uploadedDocs) || uploadedDocs.length === 0) return;
  for (const raw of uploadedDocs) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as { document_type?: string; file_url?: string; expiry_date?: string | null };
    const docType = String(item.document_type || '').trim().toUpperCase();
    const fileUrl = String(item.file_url || '').trim();
    const expiryDate = item.expiry_date ? String(item.expiry_date).trim() : null;
    if (!docType || !fileUrl) continue;

    const { data: existing } = await supabase
      .from('vehicle_documents')
      .select('id')
      .eq('fleet_id', fleetId)
      .eq('document_type', docType)
      .order('created_at', { ascending: false })
      .limit(1);

    if (existing?.[0]?.id) {
      await supabase
        .from('vehicle_documents')
        .update({
          file_url: fileUrl,
          expiry_date: expiryDate,
          is_verified: true,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing[0].id);
    } else {
      await supabase
        .from('vehicle_documents')
        .insert({
          fleet_id: fleetId,
          document_type: docType,
          file_url: fileUrl,
          expiry_date: expiryDate,
          is_verified: true,
        });
    }
  }
}

async function propagateVehicleDetailsToCrm(
  supabase: any,
  vehicle: any,
  oldRegNumber?: string | null
) {
  const newReg = String(vehicle?.registration_number || '').trim().toUpperCase();
  const prevReg = String(oldRegNumber || '').trim().toUpperCase();
  const brand = String(vehicle?.vehicle_variants?.vehicle_models?.brand_name || '').trim();
  const model = String(vehicle?.vehicle_variants?.vehicle_models?.model_name || '').trim();
  const fuel = String(vehicle?.vehicle_variants?.fuel_type || '').trim();
  const brandModel = [brand, model].filter(Boolean).join(' ').trim();
  if (!vehicle?.id) return { crmExtensionsUpdated: 0, masterSplitsUpdated: 0 };

  let crmExtensionsUpdated = 0;
  let masterSplitsUpdated = 0;

  try {
    // 1. Update crm_booking_extensions matching vehicle_id or old/new reg number
    const orParts = [`vehicle_id.eq.${vehicle.id}`];
    if (newReg) orParts.push(`vehicle_number.ilike.${newReg}`);
    if (prevReg && prevReg !== newReg) orParts.push(`vehicle_number.ilike.${prevReg}`);
    const { data: extRows } = await supabase
      .from('crm_booking_extensions')
      .select('id')
      .or(orParts.join(','));
    if (Array.isArray(extRows) && extRows.length > 0) {
      const extIds = extRows.map((r: any) => r.id);
      const patch: Record<string, any> = { updated_at: new Date().toISOString() };
      if (newReg) patch.vehicle_number = newReg;
      if (brand) patch.vehicle_brand = brand;
      if (model) patch.vehicle_model = model;
      if (fuel) patch.fuel_type = fuel;
      const { error: uErr } = await supabase
        .from('crm_booking_extensions')
        .update(patch)
        .in('id', extIds);
      if (!uErr) crmExtensionsUpdated = extIds.length;
    }
  } catch {
    // Non-fatal sync
  }

  try {
    // 2. Update crm_master_options partner_booking_5050 rows
    const { data: optRows } = await supabaseAdmin()
      .from('crm_master_options')
      .select('id, metadata')
      .eq('category', 'partner_booking_5050');
    if (Array.isArray(optRows)) {
      for (const row of optRows) {
        const meta = row?.metadata && typeof row.metadata === 'object' ? row.metadata : null;
        if (!meta) continue;
        const mFleetId = String(meta.fleet_id || '').trim();
        const mReg = String(meta.vehicle_number || '').trim().toUpperCase();
        const matched =
          (mFleetId && mFleetId === String(vehicle.id)) ||
          (newReg && mReg === newReg) ||
          (prevReg && mReg === prevReg);
        if (!matched) continue;
        const nextMeta = {
          ...meta,
          fleet_id: vehicle.id,
          ...(newReg ? { vehicle_number: newReg } : {}),
          ...(brandModel ? { vehicle_brand_model: brandModel } : {}),
          ...(fuel ? { vehicle_fuel_type: fuel } : {}),
        };
        const { error: oErr } = await supabase
          .from('crm_master_options')
          .update({ metadata: nextMeta })
          .eq('id', row.id);
        if (!oErr) masterSplitsUpdated += 1;
      }
    }
  } catch {
    // Non-fatal sync
  }

  return { crmExtensionsUpdated, masterSplitsUpdated };
}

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

  let variantId = sanitizeUuid(body.variant_id);
  const reqBrand = body.brand_name ? String(body.brand_name).trim() : '';
  const reqModel = body.model_name ? String(body.model_name).trim() : '';
  const reqFuel = body.fuel_type ? String(body.fuel_type).trim() : '';
  if (reqBrand && reqModel) {
    try {
      variantId = await resolveVariantForBrandModel(supabase, reqBrand, reqModel, variantId, reqFuel || null);
    } catch (e: any) {
      return NextResponse.json({ success: false, message: e?.message || 'Failed to resolve brand/model' }, { status: 400 });
    }
  }
  if (!variantId) {
    return NextResponse.json({ success: false, message: 'variant_id or valid brand/model is required' }, { status: 400 });
  }

  const regNumber = body.registration_number ? String(body.registration_number).trim().toUpperCase() : null;
  const chassisNumber = body.chassis_number ? String(body.chassis_number).trim() : null;
  const vendorId = sanitizeUuid(body.vendor_id);
  const defaultDriverId = sanitizeUuid(body.default_driver_id);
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

  let finalVehicle = vehicle;
  if (Array.isArray(body.uploaded_docs) && body.uploaded_docs.length > 0) {
    await upsertUploadedVehicleDocs(supabase, vehicle.id, body.uploaded_docs);
    const { data: refreshed } = await supabase
      .from('actual_fleet')
      .select(`
        *,
        vehicle_variants ( id, variant_name, fuel_type, vehicle_models ( id, brand_name, model_name, vehicle_categories ( id, name ) ) ),
        vendors ( id, company_name, phone ),
        drivers ( id, full_name, phone ),
        vehicle_documents ( id, document_type, file_url, expiry_date, is_verified, created_at )
      `)
      .eq('id', vehicle.id)
      .single();
    if (refreshed) finalVehicle = refreshed;
  }

  await supabase.from('audit_logs').insert({
    user_id: auth.user.id,
    action: 'CREATE_FLEET_VEHICLE',
    entity_name: 'actual_fleet',
    entity_id: vehicle.id,
    new_values: { registration_number: regNumber, vendor_id: vendorId, status },
  });

  return NextResponse.json({ success: true, vehicle: finalVehicle }, { status: 201 });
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

  const { data: prevVehicle } = await supabase
    .from('actual_fleet')
    .select('id, registration_number')
    .eq('id', id)
    .maybeSingle();

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  let resolvedVariantId = sanitizeUuid(body.variant_id);
  const reqBrand = body.brand_name ? String(body.brand_name).trim() : '';
  const reqModel = body.model_name ? String(body.model_name).trim() : '';
  const reqFuel = body.fuel_type ? String(body.fuel_type).trim() : '';
  if (reqBrand && reqModel) {
    try {
      resolvedVariantId = await resolveVariantForBrandModel(supabase, reqBrand, reqModel, resolvedVariantId, reqFuel || null);
    } catch (e: any) {
      return NextResponse.json({ success: false, message: e?.message || 'Failed to resolve brand/model' }, { status: 400 });
    }
  }
  if (resolvedVariantId) updates.variant_id = resolvedVariantId;
  if (body.registration_number !== undefined) {
    updates.registration_number = body.registration_number
      ? String(body.registration_number).trim().toUpperCase()
      : null;
  }
  if (body.chassis_number !== undefined) {
    updates.chassis_number = body.chassis_number ? String(body.chassis_number).trim() : null;
  }
  if (body.vendor_id !== undefined) updates.vendor_id = sanitizeUuid(body.vendor_id);
  if (body.default_driver_id !== undefined) updates.default_driver_id = sanitizeUuid(body.default_driver_id);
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

  let finalVehicle = vehicle;
  if (Array.isArray(body.uploaded_docs) && body.uploaded_docs.length > 0) {
    await upsertUploadedVehicleDocs(supabase, vehicle.id, body.uploaded_docs);
    const { data: refreshed } = await supabase
      .from('actual_fleet')
      .select(`
        *,
        vehicle_variants ( id, variant_name, fuel_type, vehicle_models ( id, brand_name, model_name, vehicle_categories ( id, name ) ) ),
        vendors ( id, company_name, phone ),
        drivers ( id, full_name, phone ),
        vehicle_documents ( id, document_type, file_url, expiry_date, is_verified, created_at )
      `)
      .eq('id', vehicle.id)
      .single();
    if (refreshed) finalVehicle = refreshed;
  }

  const syncResult = await propagateVehicleDetailsToCrm(supabase, finalVehicle, prevVehicle?.registration_number || null);

  await supabase.from('audit_logs').insert({
    user_id: auth.user.id,
    action: 'UPDATE_FLEET_VEHICLE',
    entity_name: 'actual_fleet',
    entity_id: vehicle.id,
    new_values: { ...updates, auto_sync: syncResult },
  });

  return NextResponse.json({ success: true, vehicle: finalVehicle, auto_sync: syncResult });
}

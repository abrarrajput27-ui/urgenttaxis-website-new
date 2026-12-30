import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';

const READ_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher', 'operations', 'finance', 'fleet_manager'];
const WRITE_ROLES = ['super_admin', 'admin', 'booking_manager', 'dispatcher', 'operations', 'fleet_manager'];
const DELETE_ROLES = ['super_admin', 'admin'];

const AGENT_CAT = 'travel_agent';
const QUOTE_CAT = 'travel_agent_quote';
const IMPORT_LOG_CAT = 'travel_agent_import_log';

function cleanPhone10(raw: unknown): string {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function normKey(raw: unknown): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function titleCase(raw: unknown): string {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\b([a-zA-Z])/g, (m) => m.toUpperCase());
}

function buildAgentMeta(body: Record<string, any>, existingMeta: Record<string, any>, actorEmail: string) {
  const name = titleCase(body.name ?? body.company_name ?? existingMeta.name);
  const city = titleCase(body.city ?? body.location ?? existingMeta.city ?? existingMeta.location);
  const state = titleCase(body.state ?? existingMeta.state ?? '');
  const location = city || titleCase(body.location ?? existingMeta.location);
  const phone = body.phone !== undefined ? cleanPhone10(body.phone) : cleanPhone10(existingMeta.phone);
  // NEVER silently assume whatsapp = phone when user explicitly typed a different whatsapp number
  const rawWa = body.whatsapp !== undefined ? cleanPhone10(body.whatsapp) : cleanPhone10(existingMeta.whatsapp);
  const whatsapp = rawWa || '';
  const whatsappLink =
    String(body.whatsapp_link ?? existingMeta.whatsapp_link ?? '').trim() ||
    (whatsapp.length === 10 ? `https://api.whatsapp.com/send?phone=91${whatsapp}` : '');

  const verificationStatus =
    body.verification_status === 'verified' || body.verification_status === 'unverified'
      ? body.verification_status
      : existingMeta.verification_status || 'unverified';

  const supplierStatus = String(body.supplier_status || existingMeta.supplier_status || (body.active === false ? 'inactive' : 'new'));

  return {
    ...existingMeta,
    name,
    company_name: titleCase(body.company_name ?? existingMeta.company_name ?? name),
    business_category: String(body.business_category ?? existingMeta.business_category ?? 'Tour & Travels').trim(),
    contact_person: titleCase(body.contact_person ?? existingMeta.contact_person ?? ''),
    owner_name: titleCase(body.owner_name ?? existingMeta.owner_name ?? ''),
    country: titleCase(body.country ?? existingMeta.country ?? 'India'),
    district: titleCase(body.district ?? existingMeta.district ?? ''),
    location,
    city,
    state,
    address: String(body.address ?? existingMeta.address ?? '').trim(),
    pin_code: String(body.pin_code ?? existingMeta.pin_code ?? '').replace(/\D/g, '').slice(0, 6),
    maps_link: String(body.maps_link ?? existingMeta.maps_link ?? '').trim(),
    website: String(body.website ?? existingMeta.website ?? '').trim(),
    gst_number: String(body.gst_number ?? existingMeta.gst_number ?? '').toUpperCase().trim().slice(0, 15),
    pan_number: String(body.pan_number ?? existingMeta.pan_number ?? '').toUpperCase().trim().slice(0, 10),
    reg_number: String(body.reg_number ?? existingMeta.reg_number ?? '').trim(),
    phone,
    whatsapp,
    alt_phones: String(body.alt_phones ?? existingMeta.alt_phones ?? '').trim(),
    alt_emails: String(body.alt_emails ?? existingMeta.alt_emails ?? '').trim().toLowerCase(),
    whatsapp_link: whatsappLink,
    wa_verified: body.wa_verified !== undefined ? Boolean(body.wa_verified) : Boolean(existingMeta.wa_verified),
    wa_verification_status: String(body.wa_verification_status ?? existingMeta.wa_verification_status ?? 'unverified'),
    contact_persons: Array.isArray(body.contact_persons) ? body.contact_persons : (existingMeta.contact_persons || []),
    supplier_priority: String(body.supplier_priority ?? existingMeta.supplier_priority ?? 'medium'),
    last_contacted_at: String(body.last_contacted_at ?? existingMeta.last_contacted_at ?? '').trim(),
    email: String(body.email ?? existingMeta.email ?? '').trim().toLowerCase(),
    service_areas: String(body.service_areas ?? existingMeta.service_areas ?? '').trim(),
    covered_routes: String(body.covered_routes ?? existingMeta.covered_routes ?? '').trim(),
    vehicle_types: String(body.vehicle_types ?? existingMeta.vehicle_types ?? '').trim(),
    published_rate: String(body.published_rate ?? existingMeta.published_rate ?? '').trim(),
    pricing_notes: String(body.pricing_notes ?? existingMeta.pricing_notes ?? '').trim(),
    source_url: String(body.source_url ?? existingMeta.source_url ?? '').trim(),
    source_filename: String(body.source_filename ?? existingMeta.source_filename ?? '').trim(),
    imported_at: String(body.imported_at ?? existingMeta.imported_at ?? '').trim(),
    verification_status: verificationStatus,
    supplier_status: supplierStatus,
    do_not_contact: body.do_not_contact !== undefined ? Boolean(body.do_not_contact) : Boolean(existingMeta.do_not_contact),
    opt_out: body.opt_out !== undefined ? Boolean(body.opt_out) : Boolean(existingMeta.opt_out),
    rating: body.rating !== undefined ? Number(body.rating || 0) : Number(existingMeta.rating || 0),
    payment_terms: String(body.payment_terms ?? existingMeta.payment_terms ?? '').trim(),
    assigned_staff: String(body.assigned_staff ?? existingMeta.assigned_staff ?? '').trim(),
    next_followup_at: String(body.next_followup_at ?? existingMeta.next_followup_at ?? '').trim(),
    notes: String(body.notes ?? existingMeta.notes ?? '').trim(),
    internal_remarks: String(body.internal_remarks ?? existingMeta.internal_remarks ?? '').trim(),
    active: supplierStatus !== 'inactive' && supplierStatus !== 'rejected' && body.active !== false,
    locations: Array.isArray(body.locations) ? body.locations : (existingMeta.locations || []),
    fleet: Array.isArray(body.fleet) ? body.fleet : (existingMeta.fleet || []),
    rate_cards: Array.isArray(body.rate_cards) ? body.rate_cards : (existingMeta.rate_cards || []),
    documents: Array.isArray(body.documents) ? body.documents : (existingMeta.documents || []),
    comm_log: Array.isArray(body.comm_log) ? body.comm_log : (existingMeta.comm_log || []),
    routes: Array.isArray(body.routes) ? body.routes : (existingMeta.routes || []),
    updated_by: actorEmail,
  };
}

export async function GET() {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const sb = supabaseAdmin();
    const [agentsRes, quotesRes, logsRes] = await Promise.all([
      sb
        .from('crm_master_options')
        .select('id, value, normalized_value, metadata, use_count, last_used_at, created_at, updated_at')
        .eq('category', AGENT_CAT)
        .order('updated_at', { ascending: false })
        .limit(1000),
      sb
        .from('crm_master_options')
        .select('id, value, normalized_value, metadata, use_count, last_used_at, created_at, updated_at')
        .eq('category', QUOTE_CAT)
        .order('created_at', { ascending: false })
        .limit(1000),
      sb
        .from('crm_master_options')
        .select('id, value, metadata, created_at')
        .eq('category', IMPORT_LOG_CAT)
        .order('created_at', { ascending: false })
        .limit(30),
    ]);

    if (agentsRes.error) {
      return NextResponse.json({ success: false, message: agentsRes.error.message }, { status: 500 });
    }
    if (quotesRes.error) {
      return NextResponse.json({ success: false, message: quotesRes.error.message }, { status: 500 });
    }

    const agents = (agentsRes.data || []).map((row: any) => ({
      id: row.id,
      ...(row.metadata || {}),
      name: row.metadata?.name || row.value,
      city: row.metadata?.city || row.metadata?.location || '',
      location: row.metadata?.location || row.metadata?.city || '',
      updated_at: row.updated_at,
      created_at: row.created_at,
    }));

    const quotes = (quotesRes.data || []).map((row: any) => ({
      id: row.id,
      route: row.value,
      ...(row.metadata || {}),
      updated_at: row.updated_at,
      created_at: row.created_at,
    }));

    const importLogs = (logsRes.data || []).map((row: any) => ({
      id: row.id,
      ...(row.metadata || {}),
      created_at: row.created_at,
    }));

    return NextResponse.json({ success: true, agents, quotes, importLogs });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, message: err instanceof Error ? err.message : 'Failed to load travel agents' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const kind = String(body.kind || 'agent');
    const sb = supabaseAdmin();
    const now = new Date().toISOString();

    // ── BULK EXCEL / CSV IMPORT WITH DUPLICATE PROTECTION ──
    if (kind === 'bulk_import') {
      const rows = Array.isArray(body.rows) ? body.rows : [];
      const filename = String(body.filename || 'import.xlsx').trim();
      const mode: 'skip' | 'update' | 'new' = ['skip', 'update', 'new'].includes(body.mode) ? body.mode : 'skip';

      if (rows.length === 0) {
        return NextResponse.json({ success: false, message: 'No rows provided for import.' }, { status: 400 });
      }

      const { data: existingRows, error: exErr } = await sb
        .from('crm_master_options')
        .select('id, value, normalized_value, metadata')
        .eq('category', AGENT_CAT);

      if (exErr) return NextResponse.json({ success: false, message: exErr.message }, { status: 500 });

      const byPhone = new Map<string, any>();
      const byName = new Map<string, any>();
      (existingRows || []).forEach((r: any) => {
        const p = cleanPhone10(r.metadata?.phone);
        if (p.length === 10) byPhone.set(p, r);
        const n = normKey(r.metadata?.company_name || r.metadata?.name || r.value);
        if (n) byName.set(n, r);
      });

      let created = 0;
      let updated = 0;
      let skipped = 0;
      const failedRows: Array<{ rowNumber: number; name: string; reason: string; raw: any }> = [];

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i] || {};
        const name = titleCase(r.name || r.company_name || '');
        const phone = cleanPhone10(r.phone);
        const city = titleCase(r.city || r.location || '');

        if (!name) {
          failedRows.push({ rowNumber: i + 1, name: '', reason: 'Missing Agency / Company Name', raw: r });
          continue;
        }
        if (!city && !r.address) {
          failedRows.push({ rowNumber: i + 1, name, reason: 'Missing City / Service Area', raw: r });
          continue;
        }

        const nameKey = normKey(name);
        const dup = (phone.length === 10 ? byPhone.get(phone) : null) || byName.get(nameKey) || null;

        if (dup && mode === 'skip') {
          skipped++;
          continue;
        }

        if (dup && mode === 'update') {
          const prev = dup.metadata || {};
          const isPrevVerified = prev.verification_status === 'verified';
          // NEVER overwrite verified information with unverified imported data
          const mergedMeta = {
            ...prev,
            address: prev.address || String(r.address || '').trim(),
            website: prev.website || String(r.website || '').trim(),
            email: prev.email || String(r.email || '').trim().toLowerCase(),
            alt_phones: prev.alt_phones || String(r.alt_phones || '').trim(),
            vehicle_types: prev.vehicle_types || String(r.vehicle_types || '').trim(),
            published_rate: prev.published_rate || String(r.published_rate || '').trim(),
            pricing_notes: prev.pricing_notes || String(r.pricing_notes || '').trim(),
            source_url: prev.source_url || String(r.source_url || '').trim(),
            whatsapp_link: prev.whatsapp_link || String(r.whatsapp_link || '').trim(),
            service_areas: prev.service_areas || String(r.service_areas || city).trim(),
            state: prev.state || titleCase(r.state || 'Bihar'),
            notes: [prev.notes, r.notes ? `[Import ${filename}] ${r.notes}` : ''].filter(Boolean).join('\n'),
            verification_status: isPrevVerified ? 'verified' : 'unverified',
            source_filename: prev.source_filename || filename,
            imported_at: prev.imported_at || now,
            updated_by: auth.user.email || '',
          };
          const { error: uErr } = await sb
            .from('crm_master_options')
            .update({ metadata: mergedMeta, updated_at: now })
            .eq('id', dup.id);
          if (uErr) failedRows.push({ rowNumber: i + 1, name, reason: uErr.message, raw: r });
          else updated++;
          continue;
        }

        const normVal =
          mode === 'new' && dup
            ? `${normKey(city || 'in')}__${phone || nameKey}__${Date.now().toString(36)}_${i}`
            : `${normKey(city || 'in')}__${phone || nameKey}`;

        const meta = buildAgentMeta(
          {
            ...r,
            name,
            company_name: name,
            city,
            location: city,
            state: r.state || 'Bihar',
            phone,
            whatsapp: cleanPhone10(r.whatsapp),
            whatsapp_link: r.whatsapp_link || '',
            wa_verified: false,
            verification_status: 'unverified',
            supplier_status: 'new',
            source_filename: filename,
            imported_at: now,
            comm_log: [
              {
                id: `imp_${Date.now()}_${i}`,
                channel: 'Import',
                summary: `Imported from ${filename} (Unverified — verify phone/WhatsApp before marking verified)`,
                actor: auth.user.email || 'Admin',
                created_at: now,
              },
            ],
          },
          {},
          auth.user.email || ''
        );

        const { data: ins, error: iErr } = await sb
          .from('crm_master_options')
          .upsert(
            {
              category: AGENT_CAT,
              value: name,
              normalized_value: normVal,
              metadata: meta,
              created_by: auth.user.id,
              created_at: now,
              updated_at: now,
            },
            { onConflict: 'category,normalized_value' }
          )
          .select('id, value, metadata')
          .single();

        if (iErr) {
          failedRows.push({ rowNumber: i + 1, name, reason: iErr.message, raw: r });
        } else {
          created++;
          if (phone.length === 10) byPhone.set(phone, ins);
          if (nameKey) byName.set(nameKey, ins);
        }
      }

      // Save import audit log
      await sb.from('crm_master_options').insert({
        category: IMPORT_LOG_CAT,
        value: filename,
        normalized_value: `log_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        metadata: {
          filename,
          imported_by: auth.user.email || 'Admin',
          imported_at: now,
          mode,
          total: rows.length,
          created,
          updated,
          skipped,
          failed: failedRows.length,
        },
        created_by: auth.user.id,
        created_at: now,
        updated_at: now,
      });

      return NextResponse.json({
        success: true,
        summary: { total: rows.length, created, updated, skipped, failed: failedRows.length },
        failedRows,
      });
    }

    // ── CREATE ROUTE QUOTE REQUEST(S) ──
    if (kind === 'quote') {
      const pickup = titleCase(body.pickup);
      const drop = titleCase(body.drop);
      const pickupDatetime = String(body.pickup_datetime || '').trim();
      const returnDate = String(body.return_date || '').trim();
      const tripType = String(body.trip_type || 'One Way').trim();
      const vehicleType = String(body.vehicle_type || 'Sedan').trim();
      const seatingCapacity = String(body.seating_capacity || '').trim();
      const acType = String(body.ac_type || 'AC').trim();
      const notes = String(body.notes || '').trim();
      const agentIds: string[] = Array.isArray(body.agent_ids)
        ? body.agent_ids.map((x: unknown) => String(x)).filter(Boolean)
        : body.agent_id
          ? [String(body.agent_id)]
          : [];

      if (!pickup || !drop) {
        return NextResponse.json({ success: false, message: 'Pickup and Drop locations are required.' }, { status: 400 });
      }
      if (agentIds.length === 0) {
        return NextResponse.json({ success: false, message: 'Please select at least one Travel Agent.' }, { status: 400 });
      }

      const { data: agentRows, error: agErr } = await sb
        .from('crm_master_options')
        .select('id, value, metadata')
        .eq('category', AGENT_CAT)
        .in('id', agentIds);

      if (agErr) return NextResponse.json({ success: false, message: agErr.message }, { status: 500 });

      const routeLabel = `${pickup} → ${drop}`;
      const routeId = `RT-${Date.now().toString(36).toUpperCase().slice(-5)}`;
      const inserts = (agentRows || []).map((ag: any, idx: number) => {
        const meta = ag.metadata || {};
        const norm = `q_${Date.now().toString(36)}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
        return {
          category: QUOTE_CAT,
          value: routeLabel,
          normalized_value: norm,
          metadata: {
            route_id: routeId,
            agent_id: ag.id,
            agent_name: meta.name || ag.value,
            agent_company: meta.company_name || '',
            agent_phone: meta.phone || '',
            agent_whatsapp: meta.whatsapp || '',
            agent_location: meta.city || meta.location || '',
            pickup,
            drop,
            pickup_datetime: pickupDatetime,
            return_date: returnDate,
            trip_type: tripType,
            duration_days: Number(body.duration_days || 1),
            approx_km: body.approx_km ? Number(body.approx_km) : null,
            passengers: body.passengers ? Number(body.passengers) : null,
            luggage: String(body.luggage || '').trim(),
            ac_type: acType,
            vehicle_type: vehicleType,
            seating_capacity: seatingCapacity,
            vehicle_qty: Number(body.vehicle_qty || 1),
            itinerary: String(body.itinerary || '').trim(),
            duty_timings: String(body.duty_timings || '').trim(),
            quoted_rate: null,
            min_km: null,
            driver_allowance: null,
            night_halt: null,
            toll_extra: '',
            parking_note: '',
            tax_note: '',
            gst_note: '',
            total_estimated_cost: null,
            quote_received_date: '',
            quote_validity: '',
            attachment_url: '',
            status: 'pending',
            booking_ref: '',
            notes,
            sent_by: auth.user.email || '',
            sent_at: now,
            updated_at: now,
          },
          created_by: auth.user.id,
          created_at: now,
          updated_at: now,
        };
      });

      if (inserts.length === 0) {
        return NextResponse.json({ success: false, message: 'No valid travel agents found.' }, { status: 400 });
      }

      const { data: inserted, error: insErr } = await sb
        .from('crm_master_options')
        .insert(inserts)
        .select('id, value, metadata, created_at, updated_at');

      if (insErr) return NextResponse.json({ success: false, message: insErr.message }, { status: 500 });

      const createdQuotes = (inserted || []).map((r: any) => ({
        id: r.id,
        route: r.value,
        ...(r.metadata || {}),
        created_at: r.created_at,
        updated_at: r.updated_at,
      }));

      return NextResponse.json({ success: true, quotes: createdQuotes }, { status: 201 });
    }

    // ── CREATE / UPSERT SINGLE TRAVEL AGENT ──
    const name = titleCase(body.name || body.company_name);
    const city = titleCase(body.city || body.location);
    const phone = cleanPhone10(body.phone);

    if (!name || !city || phone.length < 10) {
      return NextResponse.json(
        { success: false, message: 'Agency Name, City/Location, and valid 10-digit Mobile Number are required.' },
        { status: 400 }
      );
    }

    const normalized_value = `${normKey(city)}__${phone}`;
    const { data: existing } = await sb
      .from('crm_master_options')
      .select('id, metadata, use_count')
      .eq('category', AGENT_CAT)
      .eq('normalized_value', normalized_value)
      .maybeSingle();

    const metadata = buildAgentMeta(body, existing?.metadata || {}, auth.user.email || '');

    if (existing) {
      const { data: updated, error: updErr } = await sb
        .from('crm_master_options')
        .update({
          value: metadata.name,
          metadata,
          use_count: (existing.use_count || 1) + 1,
          last_used_at: now,
          updated_at: now,
        })
        .eq('id', existing.id)
        .select('id, value, metadata, created_at, updated_at')
        .single();
      if (updErr) return NextResponse.json({ success: false, message: updErr.message }, { status: 500 });
      return NextResponse.json({
        success: true,
        updated: true,
        agent: { id: updated.id, ...(updated.metadata || {}), created_at: updated.created_at, updated_at: updated.updated_at },
      });
    }

    const { data: inserted, error: insErr } = await sb
      .from('crm_master_options')
      .insert({
        category: AGENT_CAT,
        value: metadata.name,
        normalized_value,
        metadata,
        created_by: auth.user.id,
        created_at: now,
        updated_at: now,
      })
      .select('id, value, metadata, created_at, updated_at')
      .single();

    if (insErr) return NextResponse.json({ success: false, message: insErr.message }, { status: 500 });
    return NextResponse.json(
      {
        success: true,
        agent: { id: inserted.id, ...(inserted.metadata || {}), created_at: inserted.created_at, updated_at: inserted.updated_at },
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, message: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const id = String(body.id || '').trim();
    const kind = String(body.kind || 'quote');
    if (!id) {
      return NextResponse.json({ success: false, message: 'Record id is required.' }, { status: 400 });
    }

    const sb = supabaseAdmin();
    const now = new Date().toISOString();

    const { data: existing, error: fetchErr } = await sb
      .from('crm_master_options')
      .select('id, category, value, metadata')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json({ success: false, message: 'Record not found.' }, { status: 404 });
    }

    if (kind === 'agent' || existing.category === AGENT_CAT) {
      const nextMeta = buildAgentMeta(body, existing.metadata || {}, auth.user.email || '');
      const { data: updated, error: updErr } = await sb
        .from('crm_master_options')
        .update({ value: nextMeta.name, metadata: nextMeta, updated_at: now, last_used_at: now })
        .eq('id', id)
        .select('id, value, metadata, created_at, updated_at')
        .single();

      if (updErr) return NextResponse.json({ success: false, message: updErr.message }, { status: 500 });
      return NextResponse.json({
        success: true,
        agent: { id: updated.id, ...(updated.metadata || {}), created_at: updated.created_at, updated_at: updated.updated_at },
      });
    }

    // Update Quote & auto-sync route-wise rate into the agent's profile (non-destructive history)
    const prev = existing.metadata || {};
    const quotedRate =
      body.quoted_rate === '' || body.quoted_rate === null || body.quoted_rate === undefined
        ? prev.quoted_rate
        : Number(body.quoted_rate);
    const nextStatus =
      body.status ||
      (quotedRate !== null && quotedRate !== undefined && Number(quotedRate) > 0 && prev.status === 'pending'
        ? 'rate_received'
        : prev.status);

    const nextMeta = {
      ...prev,
      quoted_rate: quotedRate === null || quotedRate === undefined || Number.isNaN(Number(quotedRate)) ? null : Number(quotedRate),
      min_km: body.min_km !== undefined ? (body.min_km === '' ? null : Number(body.min_km)) : prev.min_km,
      driver_allowance: body.driver_allowance !== undefined ? (body.driver_allowance === '' ? null : Number(body.driver_allowance)) : prev.driver_allowance,
      night_halt: body.night_halt !== undefined ? (body.night_halt === '' ? null : Number(body.night_halt)) : prev.night_halt,
      toll_extra: body.toll_extra !== undefined ? String(body.toll_extra).trim() : (prev.toll_extra || ''),
      parking_note: body.parking_note !== undefined ? String(body.parking_note).trim() : (prev.parking_note || ''),
      tax_note: body.tax_note !== undefined ? String(body.tax_note).trim() : (prev.tax_note || ''),
      gst_note: body.gst_note !== undefined ? String(body.gst_note).trim() : (prev.gst_note || ''),
      total_estimated_cost:
        body.total_estimated_cost !== undefined
          ? (body.total_estimated_cost === '' ? null : Number(body.total_estimated_cost))
          : prev.total_estimated_cost,
      quote_received_date:
        body.quote_received_date !== undefined
          ? String(body.quote_received_date)
          : prev.quote_received_date || (quotedRate ? now.slice(0, 10) : ''),
      quote_validity: body.quote_validity !== undefined ? String(body.quote_validity) : (prev.quote_validity || ''),
      attachment_url: body.attachment_url !== undefined ? String(body.attachment_url).trim() : (prev.attachment_url || ''),
      status: nextStatus,
      booking_ref: body.booking_ref !== undefined ? String(body.booking_ref).trim().toUpperCase() : (prev.booking_ref || ''),
      notes: body.notes !== undefined ? String(body.notes).trim() : (prev.notes || ''),
      updated_by: auth.user.email || '',
      updated_at: now,
    };

    const { data: updated, error: updErr } = await sb
      .from('crm_master_options')
      .update({ metadata: nextMeta, updated_at: now, last_used_at: now })
      .eq('id', id)
      .select('id, value, metadata, created_at, updated_at')
      .single();

    if (updErr) return NextResponse.json({ success: false, message: updErr.message }, { status: 500 });

    if (nextMeta.agent_id && nextMeta.quoted_rate && Number(nextMeta.quoted_rate) > 0) {
      const { data: agRow } = await sb
        .from('crm_master_options')
        .select('id, metadata')
        .eq('id', nextMeta.agent_id)
        .eq('category', AGENT_CAT)
        .maybeSingle();

      if (agRow) {
        const agMeta = agRow.metadata || {};
        const prevRoutes = Array.isArray(agMeta.routes) ? [...agMeta.routes] : [];
        const routeKey = `${normKey(nextMeta.pickup)}__${normKey(nextMeta.drop)}__${normKey(nextMeta.vehicle_type)}`;
        const entry = {
          key: routeKey,
          route: `${nextMeta.pickup} → ${nextMeta.drop}`,
          pickup: nextMeta.pickup,
          drop: nextMeta.drop,
          vehicle_type: nextMeta.vehicle_type || 'Sedan',
          trip_type: nextMeta.trip_type || 'One Way',
          rate: Number(nextMeta.quoted_rate),
          toll_extra: nextMeta.toll_extra || '',
          updated_at: now,
        };
        const idx = prevRoutes.findIndex((r: any) => r.key === routeKey);
        if (idx >= 0) prevRoutes[idx] = entry;
        else prevRoutes.unshift(entry);

        await sb
          .from('crm_master_options')
          .update({ metadata: { ...agMeta, routes: prevRoutes.slice(0, 100) }, updated_at: now })
          .eq('id', agRow.id);
      }
    }

    return NextResponse.json({
      success: true,
      quote: { id: updated.id, route: updated.value, ...(updated.metadata || {}), created_at: updated.created_at, updated_at: updated.updated_at },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, message: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAdminRoles(DELETE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const id = req.nextUrl.searchParams.get('id') || '';
    if (!id) {
      return NextResponse.json({ success: false, message: 'id is required.' }, { status: 400 });
    }
    const sb = supabaseAdmin();
    const { error } = await sb
      .from('crm_master_options')
      .delete()
      .eq('id', id)
      .in('category', [AGENT_CAT, QUOTE_CAT]);

    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, message: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { formatVehicleNumber, normalizePhone } from '@/lib/crm/calculations';

const ALLOWED_ROLES = ['super_admin', 'admin', 'insurance', 'operations'];

/**
 * Safely converts real-world Excel/CSV date strings into Postgres-safe YYYY-MM-DD (or null).
 * Handles ISO, DD/MM/YYYY, MM/DD/YYYY, M/D/YY, Excel serial numbers, and text dates.
 * Returns null for garbage strings like "NOT FATCH" or insurer names so batches never fail.
 */
function sanitizeIsoDate(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s || /^[-–—]+$/.test(s)) return null;
  if (/^(n\/?a|nil|none|null|not\s*fetch|not\s*fatch|pending|unknown|tbd)$/i.test(s)) return null;

  // Already YYYY-MM-DD (or ISO timestamp)
  const isoMatch = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (y >= 1990 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const check = new Date(Date.UTC(y, m - 1, d));
      if (check.getUTCFullYear() === y && check.getUTCMonth() === m - 1 && check.getUTCDate() === d) {
        return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }
    return null;
  }

  // Excel serial date number (e.g., 45338 -> 2024-02-16)
  if (/^\d{5}(?:\.\d+)?$/.test(s)) {
    const serial = Math.floor(Number(s));
    if (serial > 25000 && serial < 75000) {
      const utcMs = Date.UTC(1899, 11, 30) + serial * 86400000;
      const dt = new Date(utcMs);
      if (!Number.isNaN(dt.getTime())) {
        return dt.toISOString().slice(0, 10);
      }
    }
    return null;
  }

  // Slash / dash / dot separated dates: DD/MM/YYYY, MM/DD/YYYY, M/D/YY, DD-MM-YY
  const sepMatch = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/);
  if (sepMatch) {
    const a = Number(sepMatch[1]);
    const b = Number(sepMatch[2]);
    let y = Number(sepMatch[3]);
    const twoDigitYear = sepMatch[3].length === 2;
    if (twoDigitYear) y += y >= 70 ? 1900 : 2000;
    if (y >= 1990 && y <= 2100) {
      let day: number;
      let month: number;
      if (a > 12 && b >= 1 && b <= 12) {
        // Definitely DD/MM/YYYY (e.g. 16/02/2024)
        day = a;
        month = b;
      } else if (b > 12 && a >= 1 && a <= 12) {
        // Definitely MM/DD/YYYY or M/D/YY (e.g. 5/15/26, 6/30/26)
        month = a;
        day = b;
      } else if (a >= 1 && a <= 12 && b >= 1 && b <= 12) {
        // Both <= 12: 4-digit year defaults to Indian DD/MM/YYYY; 2-digit Excel raw defaults to M/D/YY
        if (twoDigitYear) {
          month = a;
          day = b;
        } else {
          day = a;
          month = b;
        }
      } else {
        return null;
      }
      const check = new Date(Date.UTC(y, month - 1, day));
      if (check.getUTCFullYear() === y && check.getUTCMonth() === month - 1 && check.getUTCDate() === day) {
        return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      }
    }
    return null;
  }

  // Fallback for textual dates (e.g. "16 Feb 2024", "March 31, 2026")
  // Reject strings that look like insurer names (only letters/spaces, no digits)
  if (!/\d/.test(s)) return null;
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    if (y >= 1990 && y <= 2100) {
      return `${y}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
    }
  }
  return null;
}

function isLikelyInsurerText(raw: unknown): string | null {
  const s = String(raw || '').trim();
  if (!s || /\d/.test(s)) return null;
  if (/(insurance|assurance|general|gic|ergo|lombard|allianz|aig|digit|acko|zurich|sompo|chola|reliance|iffco|shriram|national|oriental|united|new india|bajaj|hdfc|icici|tata|sbi|kotak|liberty|magma|raheja|royal sundaram|zuno)/i.test(s)) {
    return s;
  }
  return null;
}

function resolveVehicleCategory(input: {
  vehicle_type?: unknown;
  vehicle_number?: unknown;
  brand?: unknown;
  model?: unknown;
  variant?: unknown;
  remarks?: unknown;
}): string {
  const vt = String(input.vehicle_type || '').toLowerCase().trim();
  // Explicit standardized categories win
  if (vt === 'two wheeler' || vt === '2w') return 'Two Wheeler';
  if (vt === 'auto / e-rickshaw' || vt === '3w') return 'Auto / E-Rickshaw';
  if (vt === 'private car' || vt === '4w private') return 'Private Car';
  if (vt === 'taxi / commercial' || vt === '4w commercial') return 'Taxi / Commercial';
  if (vt === 'goods / loading' || vt === 'gcv') return 'Goods / Loading';
  if (vt === 'tempo / bus' || vt === 'bus') return 'Tempo / Bus';

  const blob = `${input.vehicle_type || ''} ${input.vehicle_number || ''} ${input.brand || ''} ${input.model || ''} ${input.variant || ''} ${input.remarks || ''}`.toLowerCase();
  if (/(two wheel|2w|bike|scooter|scooty|motorcycle|activa|splendor|pulsar|apache|bullet|royal enfield|jupiter)/.test(blob)) {
    return 'Two Wheeler';
  }
  if (/(3wt|three wheel|e-rickshaw|rickshaw|auto|3w|jsa|j\.?\s*s\.?\s*auto|lohia|erisha|green evolve|altigreen|api motors|tvs king|humsafar|garv|neev|maxima|zor grand)/.test(blob)) {
    return 'Auto / E-Rickshaw';
  }
  if (/(tata ace|ace gold|scv|lcv|lgv|mgv|gcv|hgv|hcv|goods carrier|cargo|tipper|bharatbenz|daimler|truck|goods|load carrier|loading|pickup|bol maxx|bolero maxi|intra v|super carry|\bace\b|dost|tractor|lpt|407|610 sk|709|1109)/.test(blob)) {
    return 'Goods / Loading';
  }
  if (/(traveller|tempo|bus|winger|urbania|coach|shuttle)/.test(blob)) {
    return 'Tempo / Bus';
  }
  if (/(taxi|cab|pcv|commercial|yellow|dzire tour|tour s|etios|aura|xcent|ertiga|innova|wagon r)/.test(blob)) {
    return 'Taxi / Commercial';
  }
  // Indian commercial/taxi registration patterns (e.g. DL-01-RT, HR-38, UP-xx-AT/ET/T, RJ-14-T, UK-xx-TA)
  const vehUp = String(input.vehicle_number || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (/^(DL\d{2}(RT|TA|TB|TC|TD|TE|Y|Z)|HR38|HR\d{2}(TA|TB|TC|T)|UP\d{2}(AT|ET|BT|CT|DT|FT|GT|HT|JT|KT|QT|MT|T)|RJ\d{2}T|UK\d{2}T)/.test(vehUp)) {
    return 'Taxi / Commercial';
  }
  if (/^(DL\d{2}L)/.test(vehUp)) {
    return 'Goods / Loading';
  }
  if (/(private|car|hatchback|sedan|suv|four wheeler|4w)/.test(blob)) {
    return 'Private Car';
  }
  return 'Other';
}

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(ALLOWED_ROLES);
  if (!auth.ok) return auth.response;

  const sb = supabaseAdmin();
  const params = req.nextUrl.searchParams;
  const pageParam = Number(params.get('page') || 0);
  const limitParam = Number(params.get('limit') || 0);
  const search = String(params.get('search') || '').trim();
  const statusFilter = String(params.get('status') || '').trim();
  const sortColRaw = String(params.get('sort') || 'previous_expiry_date');
  const sortAsc = params.get('dir') === 'desc' ? false : true;
  const ALLOWED_SORT = new Set(['previous_expiry_date', 'customer_name', 'created_at', 'updated_at', 'status']);
  const sortCol = ALLOWED_SORT.has(sortColRaw) ? sortColRaw : 'previous_expiry_date';
  const useServerPage = pageParam >= 1 && limitParam >= 1 && params.get('all') !== '1';
  const page = Math.max(1, Math.trunc(pageParam || 1));
  const limit = Math.min(200, Math.max(1, Math.trunc(limitParam || 50)));

  const fetchAllClients = async () => {
    const out: Record<string, unknown>[] = [];
    const pageSize = 1000;
    for (let from = 0; from < 10000; from += pageSize) {
      let q = sb
        .from('crm_insurance_clients')
        .select('*')
        .order(sortCol, { ascending: sortAsc, nullsFirst: false })
        .range(from, from + pageSize - 1);
      if (statusFilter) q = q.eq('status', statusFilter);
      if (search) {
        const safe = search.replace(/[%_,]/g, ' ');
        q = q.or(`customer_name.ilike.%${safe}%,mobile_number.ilike.%${safe}%,vehicle_number.ilike.%${safe}%`);
      }
      const { data, error } = await q;
      if (error) return { data: null, error };
      if (!data || data.length === 0) break;
      out.push(...data);
      if (data.length < pageSize) break;
    }
    return { data: out, error: null };
  };

  const fetchSimple = async (table: string, orderCol: string, ascending: boolean, maxRows: number) => {
    const out: Record<string, unknown>[] = [];
    const pageSize = 1000;
    for (let from = 0; from < maxRows; from += pageSize) {
      const { data, error } = await sb
        .from(table)
        .select('*')
        .order(orderCol, { ascending })
        .range(from, Math.min(from + pageSize - 1, maxRows - 1));
      if (error) return { data: out, error };
      if (!data || data.length === 0) break;
      out.push(...data);
      if (data.length < pageSize) break;
    }
    return { data: out, error: null };
  };

  try {
    if (useServerPage) {
      const from = (page - 1) * limit;
      const to = from + limit - 1;
      let pageQ = sb
        .from('crm_insurance_clients')
        .select('*', { count: 'exact' })
        .order(sortCol, { ascending: sortAsc, nullsFirst: false })
        .range(from, to);
      if (statusFilter) pageQ = pageQ.eq('status', statusFilter);
      if (search) {
        const safe = search.replace(/[%_,]/g, ' ');
        pageQ = pageQ.or(`customer_name.ilike.%${safe}%,mobile_number.ilike.%${safe}%,vehicle_number.ilike.%${safe}%`);
      }

      const clientsRes = await pageQ;

      if (clientsRes.error) {
        return NextResponse.json({
          success: true,
          clients: [],
          followups: [],
          quotes: [],
          totalCount: 0,
          page,
          limit,
          totalPages: 1,
          migrationPending: true,
          message: 'Run migration 035_urgent_taxis_crm_master.sql to enable Insurance CRM tables.',
        });
      }

      const pageClients = clientsRes.data || [];
      const pageIds = pageClients.map((c: Record<string, unknown>) => String(c.id || '')).filter(Boolean);
      const [followupsRes, quotesRes] = pageIds.length > 0
        ? await Promise.all([
            sb.from('crm_insurance_followups').select('*').in('client_id', pageIds).order('followup_number', { ascending: true }),
            sb.from('crm_insurance_quotes').select('*').in('client_id', pageIds).order('created_at', { ascending: false }),
          ])
        : [{ data: [], error: null }, { data: [], error: null }];

      const totalCount = clientsRes.count ?? pageClients.length;
      return NextResponse.json({
        success: true,
        clients: pageClients,
        followups: followupsRes.data || [],
        quotes: quotesRes.data || [],
        totalCount,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(totalCount / limit)),
      });
    }

    const [clientsRes, followupsRes, quotesRes] = await Promise.all([
      fetchAllClients(),
      fetchSimple('crm_insurance_followups', 'followup_number', true, 10000),
      fetchSimple('crm_insurance_quotes', 'created_at', false, 10000),
    ]);

    if (clientsRes.error) {
      return NextResponse.json({
        success: true,
        clients: [],
        followups: [],
        quotes: [],
        migrationPending: true,
        message: 'Run migration 035_urgent_taxis_crm_master.sql to enable Insurance CRM tables.',
      });
    }

    const all = clientsRes.data || [];
    return NextResponse.json({
      success: true,
      clients: all,
      followups: followupsRes.data || [],
      quotes: quotesRes.data || [],
      totalCount: all.length,
      page: 1,
      limit: all.length,
      totalPages: 1,
    });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Error loading insurance CRM' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(ALLOWED_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const action = String(body.action || 'create_client');
    const sb = supabaseAdmin();

    // 1. Bulk Excel/CSV import with intelligent duplicate merge by normalized vehicle number
    // Batched (2-3 Supabase calls per chunk instead of 2 per row) to prevent Cloudflare Worker subrequest limits.
    if (action === 'import_clients') {
      const rows = Array.isArray(body.rows) ? body.rows : [];
      if (rows.length === 0) {
        return NextResponse.json({ success: false, message: 'No rows provided' }, { status: 400 });
      }
      let inserted = 0;
      let merged = 0;
      let skipped = 0;
      const nowIso = new Date().toISOString();

      // Collect unique normalized vehicles for a SINGLE batched lookup
      const uniqueVehs = Array.from(
        new Set(
          rows
            .map((r: Record<string, unknown>) => formatVehicleNumber(String(r.vehicle_number || '')))
            .filter(Boolean)
        )
      );

      const existingByVeh = new Map<string, Record<string, unknown>>();
      if (uniqueVehs.length > 0) {
        const lookupChunk = 250;
        for (let i = 0; i < uniqueVehs.length; i += lookupChunk) {
          const slice = uniqueVehs.slice(i, i + lookupChunk);
          const { data: exRows, error: exErr } = await sb
            .from('crm_insurance_clients')
            .select('*')
            .in('normalized_vehicle', slice);
          if (exErr) {
            return NextResponse.json({ success: false, message: exErr.message || 'Failed lookup during import' }, { status: 500 });
          }
          for (const ex of exRows || []) {
            if (ex.normalized_vehicle) {
              existingByVeh.set(String(ex.normalized_vehicle), ex as Record<string, unknown>);
            }
          }
        }
      }

      const toInsertMap = new Map<string, Record<string, unknown>>();
      const toInsertNoVeh: Record<string, unknown>[] = [];
      const toUpdateMap = new Map<string, Record<string, unknown>>();
      const batchTag = Date.now().toString(36).toUpperCase();

      const buildRecord = (r: Record<string, unknown>, ex?: Record<string, unknown>, noVehKey = '') => {
        const veh = formatVehicleNumber(String(r.vehicle_number || '')) || String(ex?.vehicle_number || '');
        const phone = normalizePhone(String(r.mobile_number || '')) || String(ex?.mobile_number || '');
        const name = String(r.customer_name || '').trim() || String(ex?.customer_name || '') || (veh ? `Owner (${veh})` : phone ? `Owner (${phone})` : 'Unnamed Lead');
        const safeRegDate = sanitizeIsoDate(r.registration_date) ?? sanitizeIsoDate(ex?.registration_date);
        const safeExpDate = sanitizeIsoDate(r.previous_expiry_date) ?? sanitizeIsoDate(ex?.previous_expiry_date);
        // Rescue insurer name if Excel column shift put it into previous_expiry_date
        const rescuedInsurer = !sanitizeIsoDate(r.previous_expiry_date) ? isLikelyInsurerText(r.previous_expiry_date) : null;
        return {
          ...(ex?.id ? { id: ex.id } : {}),
          customer_name: name,
          mobile_number: phone || '',
          // NOT NULL column in crm_insurance_clients — always use '' instead of null
          normalized_phone: phone || (ex?.normalized_phone ? String(ex.normalized_phone) : ''),
          vehicle_number: veh || '',
          // NOT NULL UNIQUE column in crm_insurance_clients — use unique placeholder when vehicle is blank
          normalized_vehicle: veh || (ex?.normalized_vehicle ? String(ex.normalized_vehicle) : noVehKey),
          vehicle_type: resolveVehicleCategory({
            vehicle_type: r.vehicle_type || ex?.vehicle_type,
            vehicle_number: veh,
            brand: r.brand || ex?.brand,
            model: r.model || ex?.model,
            variant: r.variant || ex?.variant,
            remarks: r.remarks || ex?.remarks,
          }) || 'Other',
          brand: r.brand || ex?.brand || null,
          model: r.model || ex?.model || null,
          variant: r.variant || ex?.variant || null,
          fuel_type: r.fuel_type || ex?.fuel_type || null,
          registration_date: safeRegDate,
          previous_expiry_date: safeExpDate,
          last_policy_company: r.last_policy_company || rescuedInsurer || ex?.last_policy_company || null,
          last_claim_status: r.last_claim_status || ex?.last_claim_status || null,
          reference_name: r.reference_name || ex?.reference_name || null,
          reference_number: normalizePhone(String(r.reference_number || ex?.reference_number || '')) || null,
          assigned_staff_name: r.assigned_staff_name || ex?.assigned_staff_name || null,
          remarks: r.remarks || ex?.remarks || null,
          import_source: 'excel_csv_import',
          updated_at: nowIso,
        };
      };

      for (let rowIdx = 0; rowIdx < rows.length; rowIdx++) {
        const r = rows[rowIdx] as Record<string, unknown>;
        const veh = formatVehicleNumber(String(r.vehicle_number || ''));
        const phone = normalizePhone(String(r.mobile_number || ''));
        const name = String(r.customer_name || '').trim();

        if (!veh && !phone && !name) {
          skipped++;
          continue;
        }

        const existing = veh ? existingByVeh.get(veh) : undefined;
        if (existing) {
          const prevPending = toUpdateMap.get(String(existing.id));
          const mergedRec = buildRecord(r, prevPending || existing);
          toUpdateMap.set(String(existing.id), mergedRec);
          continue;
        }

        // Preserve every non-empty Excel row (even if vehicle number / phone / name is partially missing)
        if (veh) {
          const dupInBatch = toInsertMap.get(veh);
          if (dupInBatch) {
            toInsertMap.set(veh, buildRecord(r, dupInBatch));
            merged++;
          } else {
            toInsertMap.set(veh, buildRecord(r));
          }
        } else {
          const uniqueNoVehKey = phone ? `NOV-${phone}-${batchTag}-${rowIdx}` : `NOV-${batchTag}-${rowIdx}`;
          toInsertNoVeh.push(buildRecord(r, undefined, uniqueNoVehKey));
        }
      }

      const toInsert = [...Array.from(toInsertMap.values()), ...toInsertNoVeh];
      const toUpdate = Array.from(toUpdateMap.values());

      const writeOps: Promise<{ kind: 'ins' | 'upd'; count: number; error: { message?: string } | null }>[] = [];
      if (toInsert.length > 0) {
        writeOps.push(
          Promise.resolve(sb.from('crm_insurance_clients').upsert(toInsert, { onConflict: 'normalized_vehicle' })).then(({ error }) => ({
            kind: 'ins' as const,
            count: toInsert.length,
            error,
          }))
        );
      }
      if (toUpdate.length > 0) {
        writeOps.push(
          Promise.resolve(sb.from('crm_insurance_clients').upsert(toUpdate, { onConflict: 'id' })).then(({ error }) => ({
            kind: 'upd' as const,
            count: toUpdate.length,
            error,
          }))
        );
      }
      const writeResults = await Promise.all(writeOps);
      for (const wr of writeResults) {
        if (wr.error) {
          return NextResponse.json(
            { success: false, message: wr.error.message || (wr.kind === 'ins' ? 'Bulk insert failed' : 'Bulk update failed') },
            { status: 500 }
          );
        }
        if (wr.kind === 'ins') inserted += wr.count;
        else merged += wr.count;
      }

      return NextResponse.json({
        success: true,
        summary: { inserted, merged, skipped },
        message: 'Imported Successfully',
      });
    }

    // 2. Save Follow-up 1..5
    if (action === 'save_followup') {
      const client_id = String(body.client_id || '');
      const followup_number = Math.min(5, Math.max(1, Number(body.followup_number) || 1));
      if (!client_id) return NextResponse.json({ success: false, message: 'client_id required' }, { status: 400 });

      const payload = {
        client_id,
        followup_number,
        followup_date: body.followup_date || new Date().toISOString().slice(0, 10),
        staff_name: body.staff_name || auth.user.email?.split('@')[0] || 'Staff',
        response: String(body.response || 'Call Later'),
        remarks: body.remarks || null,
        next_followup_date: body.next_followup_date || null,
        reminder_active: Boolean(body.reminder_active),
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await sb
        .from('crm_insurance_followups')
        .upsert(payload, { onConflict: 'client_id,followup_number' })
        .select()
        .single();
      if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });

      // Auto-sync client status from follow-up response
      const clientUpdates: Record<string, unknown> = {
        next_followup_date: body.next_followup_date || null,
        reminder_active: Boolean(body.reminder_active),
        updated_at: new Date().toISOString(),
      };
      if (payload.response === 'Interested') clientUpdates.status = 'Interested';
      if (payload.response === 'Done By Other' || payload.response === 'Already Done') clientUpdates.status = 'Done By Other';
      if (payload.response === 'Not Interested') clientUpdates.status = 'Not Interested';
      await sb.from('crm_insurance_clients').update(clientUpdates).eq('id', client_id);

      return NextResponse.json({ success: true, followup: data, message: 'Saved Successfully' });
    }

    // 3. Add multiple insurance quotation for a vehicle
    if (action === 'add_quote') {
      const client_id = String(body.client_id || '');
      if (!client_id) return NextResponse.json({ success: false, message: 'client_id required' }, { status: 400 });
      const { data, error } = await sb
        .from('crm_insurance_quotes')
        .insert({
          client_id,
          platform_name: String(body.platform_name || 'Noori Insurance'),
          insurer_company: String(body.insurer_company || '').trim() || 'Pending',
          net_amount: Number(body.net_amount) || 0,
          total_premium: Number(body.total_premium) || 0,
          duration_months: Number(body.duration_months) || 12,
          ncb_pct: Number(body.ncb_pct) || 0,
          idv_value: Number(body.idv_value) || 0,
          last_idv_value: Number(body.last_idv_value) || 0,
          customer_discount: Number(body.customer_discount) || 0,
          our_margin: Number(body.our_margin) || 0,
          document_url: body.document_url || null,
          status: String(body.status || 'Quote Sent'),
          notes: body.notes || null,
        })
        .select()
        .single();
      if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });

      await sb
        .from('crm_insurance_clients')
        .update({ status: body.status === 'Policy Done' ? 'Policy Done' : 'Quote Sent', updated_at: new Date().toISOString() })
        .eq('id', client_id);

      return NextResponse.json({ success: true, quote: data, message: 'Saved Successfully' });
    }

    // 3b. Update an existing insurance quotation
    if (action === 'update_quote') {
      const quote_id = String(body.quote_id || body.id || '');
      const client_id = String(body.client_id || '');
      if (!quote_id) return NextResponse.json({ success: false, message: 'quote_id required' }, { status: 400 });

      const updates = {
        platform_name: String(body.platform_name || 'Noori Insurance'),
        insurer_company: String(body.insurer_company || '').trim() || 'Pending',
        net_amount: Number(body.net_amount) || 0,
        total_premium: Number(body.total_premium) || 0,
        duration_months: Number(body.duration_months) || 12,
        ncb_pct: Number(body.ncb_pct) || 0,
        idv_value: Number(body.idv_value) || 0,
        last_idv_value: Number(body.last_idv_value) || 0,
        customer_discount: Number(body.customer_discount) || 0,
        our_margin: Number(body.our_margin) || 0,
        document_url: body.document_url || null,
        status: String(body.status || 'Quote Sent'),
        notes: body.notes || null,
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await sb
        .from('crm_insurance_quotes')
        .update(updates)
        .eq('id', quote_id)
        .select()
        .single();
      if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });

      if (client_id && (body.status === 'Policy Done' || body.status === 'Payment Pending')) {
        await sb
          .from('crm_insurance_clients')
          .update({ status: String(body.status), updated_at: new Date().toISOString() })
          .eq('id', client_id);
      }

      return NextResponse.json({ success: true, quote: data, message: 'Updated Successfully' });
    }

    // 3c. Delete an insurance quotation
    if (action === 'delete_quote') {
      const quote_id = String(body.quote_id || body.id || '');
      if (!quote_id) return NextResponse.json({ success: false, message: 'quote_id required' }, { status: 400 });
      const { error } = await sb.from('crm_insurance_quotes').delete().eq('id', quote_id);
      if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
      return NextResponse.json({ success: true, message: 'Deleted Successfully' });
    }

    // 4. Default: Create or merge single insurance client
    const veh = formatVehicleNumber(String(body.vehicle_number || ''));
    const phone = normalizePhone(String(body.mobile_number || ''));
    if (!body.customer_name || !veh || !phone) {
      return NextResponse.json({ success: false, message: 'Customer name, mobile, and vehicle number required' }, { status: 400 });
    }

    const { data: ex } = await sb
      .from('crm_insurance_clients')
      .select('id')
      .eq('normalized_vehicle', veh)
      .maybeSingle();

    const payload = {
      customer_name: String(body.customer_name).trim(),
      mobile_number: phone,
      normalized_phone: phone,
      vehicle_number: veh,
      normalized_vehicle: veh,
      vehicle_type: String(body.vehicle_type || 'Four Wheeler'),
      brand: body.brand || null,
      model: body.model || null,
      variant: body.variant || null,
      fuel_type: body.fuel_type || null,
      registration_date: body.registration_date || null,
      previous_expiry_date: body.previous_expiry_date || null,
      last_policy_company: body.last_policy_company || null,
      last_claim_status: body.last_claim_status || null,
      rc_collected: Boolean(body.rc_collected),
      last_policy_collected: Boolean(body.last_policy_collected),
      documents_collected: Boolean(body.documents_collected),
      reference_name: body.reference_name || null,
      reference_number: normalizePhone(body.reference_number || '') || null,
      assigned_staff_name: body.assigned_staff_name || null,
      status: String(body.status || 'Expiring Soon'),
      remarks: body.remarks || null,
      next_followup_date: body.next_followup_date || null,
      reminder_active: Boolean(body.reminder_active),
      policy_done_data: body.policy_done_data || {},
      updated_at: new Date().toISOString(),
    };

    if (ex) {
      const { data, error } = await sb.from('crm_insurance_clients').update(payload).eq('id', ex.id).select().single();
      if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
      return NextResponse.json({ success: true, client: data, merged: true, message: 'Updated Successfully' });
    }

    const { data, error } = await sb.from('crm_insurance_clients').insert(payload).select().single();
    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
    return NextResponse.json({ success: true, client: data, message: 'Saved Successfully' });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Error While Saving' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdminRoles(ALLOWED_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const id = String(body.id || '');
    if (!id) return NextResponse.json({ success: false, message: 'ID required' }, { status: 400 });
    const sb = supabaseAdmin();
    const updates = { ...body, updated_at: new Date().toISOString() };
    delete updates.id;
    for (const dk of ['registration_date', 'previous_expiry_date', 'next_followup_date']) {
      if (dk in updates && updates[dk] === '') updates[dk] = null;
    }
    if ('vehicle_number' in updates) {
      updates.vehicle_number = updates.vehicle_number ? formatVehicleNumber(String(updates.vehicle_number)) : '';
      updates.normalized_vehicle = updates.vehicle_number;
    }
    if ('mobile_number' in updates) {
      updates.mobile_number = updates.mobile_number ? normalizePhone(String(updates.mobile_number)) : '';
      updates.normalized_phone = updates.mobile_number;
    }
    const { data, error } = await sb.from('crm_insurance_clients').update(updates).eq('id', id).select().single();
    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
    return NextResponse.json({ success: true, client: data, message: 'Updated Successfully' });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Error While Saving' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAdminRoles(['super_admin', 'admin', 'insurance']);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) return NextResponse.json({ success: false, message: 'ID required' }, { status: 400 });
  const sb = supabaseAdmin();
  const { error } = await sb.from('crm_insurance_clients').delete().eq('id', id);
  if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  return NextResponse.json({ success: true, message: 'Deleted Successfully' });
}

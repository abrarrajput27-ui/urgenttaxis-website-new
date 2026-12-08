import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseServer } from '@/lib/supabase/server';

const ALLOWED_ROLES = ['super_admin', 'admin', 'finance', 'booking_manager'];

function csvEscape(val: unknown): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return raw.trim();
}

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(ALLOWED_ROLES);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const type = (req.nextUrl.searchParams.get('type') || 'backup_json').trim();

  if (type === 'customers_csv') {
    const { data, error } = await supabase
      .from('customers')
      .select('id, full_name, phone, email, customer_type, created_at')
      .order('created_at', { ascending: false });
    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
    const lines = [
      ['id', 'full_name', 'phone', 'email', 'customer_type', 'created_at'].join(','),
      ...(data || []).map((c) =>
        [c.id, c.full_name, c.phone, c.email || '', c.customer_type, c.created_at].map(csvEscape).join(',')
      ),
    ];
    return new NextResponse(lines.join('\n'), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="urgent_taxis_customers.csv"',
      },
    });
  }

  if (type === 'drivers_csv') {
    const { data, error } = await supabase
      .from('drivers')
      .select('id, full_name, phone, license_number, is_active, created_at')
      .order('created_at', { ascending: false });
    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
    const lines = [
      ['id', 'full_name', 'phone', 'license_number', 'is_active', 'created_at'].join(','),
      ...(data || []).map((d) =>
        [d.id, d.full_name, d.phone, d.license_number, d.is_active, d.created_at].map(csvEscape).join(',')
      ),
    ];
    return new NextResponse(lines.join('\n'), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="urgent_taxis_drivers.csv"',
      },
    });
  }

  if (type === 'vendors_csv') {
    const { data, error } = await supabase
      .from('vendors')
      .select('id, company_name, contact_person, phone, email, is_active, created_at')
      .order('created_at', { ascending: false });
    if (error) return NextResponse.json({ success: false, message: error.message }, { status: 500 });
    const lines = [
      ['id', 'company_name', 'contact_person', 'phone', 'email', 'is_active', 'created_at'].join(','),
      ...(data || []).map((v) =>
        [v.id, v.company_name, v.contact_person, v.phone, v.email || '', v.is_active, v.created_at]
          .map(csvEscape)
          .join(',')
      ),
    ];
    return new NextResponse(lines.join('\n'), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="urgent_taxis_vendors.csv"',
      },
    });
  }

  // Full JSON backup snapshot
  const [customers, drivers, vendors, fleet, bookings, payments, expenses, invoices, quotations, recoveries, reminders] =
    await Promise.all([
      supabase.from('customers').select('*').limit(1000),
      supabase.from('drivers').select('*').limit(1000),
      supabase.from('vendors').select('*').limit(1000),
      supabase.from('actual_fleet').select('*').limit(1000),
      supabase.from('bookings').select('*').limit(1000),
      supabase.from('payments').select('*').limit(1000),
      supabase.from('expenses').select('*').limit(1000),
      supabase.from('invoices').select('*').limit(1000),
      supabase.from('quotations').select('*').limit(1000),
      supabase.from('recoveries').select('*').limit(1000),
      supabase.from('reminders').select('*').limit(1000),
    ]);

  const backup = {
    exportedAt: new Date().toISOString(),
    exportedBy: auth.user.email,
    tables: {
      customers: customers.data || [],
      drivers: drivers.data || [],
      vendors: vendors.data || [],
      actual_fleet: fleet.data || [],
      bookings: bookings.data || [],
      payments: payments.data || [],
      expenses: expenses.data || [],
      invoices: invoices.data || [],
      quotations: quotations.data || [],
      recoveries: recoveries.data || [],
      reminders: reminders.data || [],
    },
  };

  return new NextResponse(JSON.stringify(backup, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="urgent-taxis-crm-backup-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(['super_admin', 'admin', 'booking_manager']);
  if (!auth.ok) return auth.response;

  const supabase = await supabaseServer();
  const body = await req.json().catch(() => null);
  if (!body || !Array.isArray(body.rows)) {
    return NextResponse.json({ success: false, message: 'rows array is required' }, { status: 400 });
  }

  let imported = 0;
  let skipped = 0;

  for (const row of body.rows.slice(0, 200)) {
    const fullName = String(row.full_name || '').trim();
    const rawPhone = String(row.phone || '').trim();
    if (!fullName || !rawPhone) {
      skipped++;
      continue;
    }
    const phone = normalizePhone(rawPhone);
    const { data: existing } = await supabase.from('customers').select('id').eq('phone', phone).maybeSingle();
    if (existing) {
      skipped++;
      continue;
    }
    const { error } = await supabase.from('customers').insert({
      full_name: fullName,
      phone,
      email: row.email ? String(row.email).trim() : null,
      phone_e164: phone,
    });
    if (error) skipped++;
    else imported++;
  }

  await supabase.from('audit_logs').insert({
    user_id: auth.user.id,
    action: 'IMPORT_CUSTOMERS_CSV',
    entity_name: 'customers',
    new_values: { imported, skipped },
  });

  return NextResponse.json({ success: true, imported, skipped });
}

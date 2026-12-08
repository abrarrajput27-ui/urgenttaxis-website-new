import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(['super_admin']);
  if (!auth.ok) return auth.response;

  const q = (req.nextUrl.searchParams.get('q') || '').trim().toLowerCase();
  const admin = supabaseAdmin();
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 100 });
  if (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }

  const users = (data?.users || [])
    .filter((u) => !q || (u.email || '').toLowerCase().includes(q) || u.id.toLowerCase().includes(q))
    .slice(0, 25)
    .map((u) => ({ id: u.id, email: u.email || '' }));

  return NextResponse.json({ success: true, users });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(['super_admin']);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 });
  }

  const action = String(body.action || 'link');
  const entityType = body.entityType === 'vendor' ? 'vendor' : body.entityType === 'customer' ? 'customer' : null;
  const entityId = String(body.entityId || '').trim();

  if (!entityType || !entityId) {
    return NextResponse.json({ success: false, message: 'entityType and entityId are required' }, { status: 400 });
  }

  const admin = supabaseAdmin();
  const tableName = entityType === 'vendor' ? 'vendors' : 'customers';

  const { data: entity, error: entErr } = await admin
    .from(tableName)
    .select(entityType === 'vendor' ? 'id, company_name, user_id, is_active' : 'id, full_name, user_id')
    .eq('id', entityId)
    .maybeSingle();

  if (entErr || !entity) {
    return NextResponse.json({ success: false, message: `${entityType} record not found` }, { status: 404 });
  }

  if (action === 'deactivate') {
    const prevUserId = (entity as any).user_id as string | null;
    if (!prevUserId) {
      return NextResponse.json({ success: false, message: 'No portal user is currently linked' }, { status: 400 });
    }

    const { error: unlinkErr } = await admin
      .from(tableName)
      .update({ user_id: null })
      .eq('id', entityId);

    if (unlinkErr) {
      return NextResponse.json({ success: false, message: unlinkErr.message }, { status: 400 });
    }

    const { data: roleRow } = await admin
      .from('roles')
      .select('id')
      .eq('role_code', entityType)
      .maybeSingle();

    if (roleRow?.id) {
      await admin
        .from('user_roles')
        .delete()
        .eq('user_id', prevUserId)
        .eq('role_id', roleRow.id);
    }

    await admin.from('audit_logs').insert({
      user_id: auth.user.id,
      action: 'PORTAL_ACCOUNT_DEACTIVATED',
      entity_name: tableName,
      entity_id: entityId,
      old_values: { user_id: prevUserId },
      new_values: { user_id: null },
    });

    return NextResponse.json({ success: true, message: 'Portal access deactivated without deleting business record.' });
  }

  if (action !== 'link') {
    return NextResponse.json({ success: false, message: 'Unsupported action' }, { status: 400 });
  }

  const authEmailOrId = String(body.authEmailOrId || '').trim().toLowerCase();
  if (!authEmailOrId) {
    return NextResponse.json({ success: false, message: 'Auth user email or ID is required' }, { status: 400 });
  }

  if ((entity as any).user_id) {
    return NextResponse.json(
      { success: false, message: 'This record already has a linked portal user. Deactivate it first.' },
      { status: 409 }
    );
  }

  // Resolve existing Supabase Auth user (never create a new real account here)
  const { data: listData, error: listErr } = await admin.auth.admin.listUsers({ perPage: 200 });
  if (listErr) {
    return NextResponse.json({ success: false, message: listErr.message }, { status: 500 });
  }

  const targetUser = (listData?.users || []).find(
    (u) => u.id.toLowerCase() === authEmailOrId || (u.email || '').toLowerCase() === authEmailOrId
  );

  if (!targetUser) {
    return NextResponse.json(
      { success: false, message: 'No existing Supabase Auth user found for that email or ID.' },
      { status: 404 }
    );
  }

  // Prevent duplicate or cross-account linking across vendors, customers, and drivers
  const [{ data: dupVendor }, { data: dupCust }, { data: dupDriver }] = await Promise.all([
    admin.from('vendors').select('id').eq('user_id', targetUser.id).limit(1).maybeSingle(),
    admin.from('customers').select('id').eq('user_id', targetUser.id).limit(1).maybeSingle(),
    admin.from('drivers').select('id').eq('user_id', targetUser.id).limit(1).maybeSingle(),
  ]);

  if (dupVendor || dupCust || dupDriver) {
    return NextResponse.json(
      {
        success: false,
        message: 'This Auth user is already linked to another vendor, customer, or driver account.',
      },
      { status: 409 }
    );
  }

  const displayName =
    entityType === 'vendor'
      ? (entity as any).company_name
      : (entity as any).full_name;

  await admin.from('user_profiles').upsert({
    id: targetUser.id,
    full_name: displayName || targetUser.email || 'Portal User',
    email: targetUser.email || `${targetUser.id}@portal.local`,
  });

  const { data: roleRow, error: roleErr } = await admin
    .from('roles')
    .select('id')
    .eq('role_code', entityType)
    .single();

  if (roleErr || !roleRow) {
    return NextResponse.json({ success: false, message: `Role '${entityType}' not found` }, { status: 500 });
  }

  const { error: assignErr } = await admin
    .from('user_roles')
    .upsert({ user_id: targetUser.id, role_id: roleRow.id }, { onConflict: 'user_id,role_id' });

  if (assignErr) {
    return NextResponse.json({ success: false, message: assignErr.message }, { status: 400 });
  }

  const { error: linkErr } = await admin
    .from(tableName)
    .update({ user_id: targetUser.id })
    .eq('id', entityId);

  if (linkErr) {
    return NextResponse.json({ success: false, message: linkErr.message }, { status: 400 });
  }

  await admin.from('audit_logs').insert({
    user_id: auth.user.id,
    action: 'PORTAL_ACCOUNT_LINKED',
    entity_name: tableName,
    entity_id: entityId,
    old_values: { user_id: null },
    new_values: { user_id: targetUser.id, auth_email: targetUser.email, role: entityType },
  });

  return NextResponse.json({
    success: true,
    linkedUserId: targetUser.id,
    message: `Linked ${targetUser.email || targetUser.id} with '${entityType}' portal access.`,
  });
}

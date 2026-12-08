import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminRoles(['super_admin', 'admin']);
    if (!auth.ok) {
      return auth.response;
    }

    const body = await req.json();
    const { toll_id, status = 'APPROVED', remarks } = body;

    if (!toll_id) {
      return NextResponse.json({ error: 'toll_id is required' }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      message: `Toll plaza ${toll_id} marked as ${status}`,
      verified_by: auth.user.email || auth.user.id,
      verified_at: new Date().toISOString(),
      remarks,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: 'Failed to verify toll rate', details: error?.message },
      { status: 500 }
    );
  }
}

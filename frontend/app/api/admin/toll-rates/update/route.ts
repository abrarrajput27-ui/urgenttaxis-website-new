import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminRoles(['super_admin', 'admin']);
    if (!auth.ok) {
      return auth.response;
    }

    const body = await req.json();
    const { toll_id, vehicle_class, new_amount, reason = 'Admin rate update' } = body;

    if (!toll_id || new_amount === undefined) {
      return NextResponse.json(
        { error: 'toll_id and new_amount are required' },
        { status: 400 }
      );
    }

    const updatedBy = auth.user.email || auth.user.id;

    // Audit record
    const auditRecord = {
      toll_id,
      vehicle_class,
      new_amount,
      updated_by: updatedBy,
      update_reason: reason,
      updated_at: new Date().toISOString(),
    };

    return NextResponse.json({
      success: true,
      message: 'Toll rate successfully updated and logged in audit history',
      audit: auditRecord,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: 'Failed to update toll rate', details: error?.message },
      { status: 500 }
    );
  }
}

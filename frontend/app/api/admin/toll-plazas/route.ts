import { NextRequest, NextResponse } from 'next/server';
import { TOLL_PLAZAS } from '@/lib/data/tolls-data';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminRoles(['super_admin', 'admin']);
    if (!auth.ok) {
      return auth.response;
    }

    // In local development or authenticated session
    return NextResponse.json({
      success: true,
      data: TOLL_PLAZAS,
      total_count: TOLL_PLAZAS.length,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: 'Failed to retrieve toll plazas', details: error?.message },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, injectedClient?: any) {
  try {
    const supabase = injectedClient || (await supabaseServer());

    // 1. Authenticate user session
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized: Authentication required' },
        { status: 401 }
      );
    }

    // 2. Authorize via user_roles join roles(role_code)
    const { data: userRoles, error: rolesError } = await supabase
      .from('user_roles')
      .select('roles(role_code)')
      .eq('user_id', user.id);

    if (rolesError) {
      return NextResponse.json(
        { error: 'Internal Server Error: Authorization check failed' },
        { status: 500 }
      );
    }

    if (!userRoles || !Array.isArray(userRoles)) {
      return NextResponse.json(
        { error: 'Forbidden: Insufficient administrative privileges' },
        { status: 403 }
      );
    }

    const rolesList =
      (userRoles as unknown as Array<{ roles: { role_code: string } | { role_code: string }[] | null }>)
        ?.map((ur) => (Array.isArray(ur.roles) ? ur.roles[0]?.role_code : ur.roles?.role_code))
        .filter((role): role is string => Boolean(role)) || [];

    const isAuthorized = rolesList.some((role: string) =>
      ['super_admin', 'admin'].includes(role)
    );

    if (!isAuthorized) {
      return NextResponse.json(
        { error: 'Forbidden: Insufficient administrative privileges' },
        { status: 403 }
      );
    }

    // Return sample discrepancy / review items for admin verification queue
    const queue = [
      {
        id: 'vq-1',
        toll_plaza_id: 'chhajrasi-nh9',
        toll_name: 'Chhajrasi Toll Plaza',
        highway: 'NH-9',
        vehicle_class: 'Sedan',
        provider_amount: 95,
        database_amount: 90,
        discrepancy_reason: 'TollGuru reported ₹95 vs Database ₹90 (annual revision check)',
        status: 'PENDING',
        created_at: new Date(Date.now() - 3600000 * 24).toISOString(),
      },
      {
        id: 'vq-2',
        toll_plaza_id: 'jewar-ye',
        toll_name: 'Jewar Toll Plaza',
        highway: 'Yamuna Expressway',
        vehicle_class: 'Tempo Traveller',
        provider_amount: 385,
        database_amount: 380,
        discrepancy_reason: 'YEIDA commercial permit revision',
        status: 'PENDING',
        created_at: new Date(Date.now() - 3600000 * 48).toISOString(),
      },
    ];

    return NextResponse.json({
      success: true,
      data: queue,
      count: queue.length,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: 'Failed to retrieve verification queue', details: error?.message },
      { status: 500 }
    );
  }
}

import { NextResponse } from 'next/server';
import { loadCentralFareState } from '@/lib/pricing/config-store';

export const dynamic = 'force-dynamic';

/**
 * Read-only public endpoint exposing ONLY the approved & published activeConfig
 * (never draftConfig or internal audit history) so client-side booking widgets
 * stay synchronized with Admin Central Fare Manager publications.
 */
export async function GET() {
  const state = await loadCentralFareState();
  const hasSupabaseUrl = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL);
  const hasServiceRoleKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);

  if (!state.dbPersistent) {
    console.error('[api/public/fare-config] Supabase unavailable; using fallback default:', {
      persistenceBlocker: state.persistenceBlocker,
      hasSupabaseUrl,
      hasServiceRoleKey,
    });
  }

  return NextResponse.json(
    {
      ok: true,
      activeConfig: state.activeConfig,
      dbPersistent: state.dbPersistent,
      configSource: state.dbPersistent ? 'supabase' : 'fallback_default',
      diagnostic: state.dbPersistent ? null : state.persistenceBlocker,
      envCheck: { hasSupabaseUrl, hasServiceRoleKey },
    },
    {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    }
  );
}

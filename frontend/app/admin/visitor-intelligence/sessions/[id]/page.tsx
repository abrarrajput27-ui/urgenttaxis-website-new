import Link from 'next/link';
import { notFound } from 'next/navigation';
import AdminShell from '@/components/admin/AdminShell';
import VisitorIntelligenceNav from '@/components/admin/VisitorIntelligenceNav';
import { getAdminPageContext } from '@/lib/auth/admin-page';

export const dynamic = 'force-dynamic';

export default async function IndividualVisitorProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, currentUser } = await getAdminPageContext();

  const { data: session } = await supabase
    .from('visitor_sessions')
    .select(
      '*, vehicle_categories(name), customers(id, full_name, phone, email), bookings(id, booking_reference, status, fare_snapshots(customer_payable))'
    )
    .eq('id', id)
    .maybeSingle();

  if (!session) notFound();

  const [eventsRes, identitiesRes, consentsRes, queueRes, logsRes] = await Promise.all([
    supabase
      .from('visitor_events')
      .select('*')
      .eq('session_id', id)
      .order('occurred_at', { ascending: false })
      .limit(100),
    supabase
      .from('visitor_identities')
      .select('*')
      .eq('session_id', id)
      .order('created_at', { ascending: false }),
    supabase
      .from('visitor_consents')
      .select('*')
      .eq('session_id', id)
      .order('recorded_at', { ascending: false }),
    supabase
      .from('recovery_queue')
      .select('*')
      .eq('session_id', id)
      .order('scheduled_for', { ascending: true }),
    supabase
      .from('recovery_logs')
      .select('*')
      .eq('session_id', id)
      .order('created_at', { ascending: false }),
  ]);

  const identity = (identitiesRes.data || [])[0] || null;
  const customer = Array.isArray(session.customers) ? session.customers[0] : session.customers;
  const booking = Array.isArray(session.bookings) ? session.bookings[0] : session.bookings;
  const bookingSnap = booking?.fare_snapshots
    ? Array.isArray(booking.fare_snapshots)
      ? booking.fare_snapshots[0]
      : booking.fare_snapshots
    : null;
  const cat = Array.isArray(session.vehicle_categories)
    ? session.vehicle_categories[0]
    : session.vehicle_categories;

  const latestConsent = (channel: string) => {
    const match = (consentsRes.data || []).find((c: any) => c.channel === channel);
    if (!match) return 'Not recorded';
    return match.consent_granted ? 'Granted ✓' : 'Withdrawn ✕';
  };

  return (
    <AdminShell user={currentUser}>
      <div className="space-y-5 max-w-7xl mx-auto">
        <VisitorIntelligenceNav
          title={`Visitor Profile: ${session.session_token.slice(0, 16)}...`}
          subtitle={`First visit ${new Date(session.first_seen_at).toLocaleString('en-IN')} • Last activity ${new Date(session.last_seen_at).toLocaleString('en-IN')}`}
        />

        {/* Top Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <p className="text-xs font-bold text-slate-600">Booking Progress</p>
            <p className="mt-1 text-lg font-extrabold text-blue-700 capitalize">
              {String(session.booking_progress_stage).replace('_', ' ')}
            </p>
            <p className="mt-1 text-xs text-slate-600">Device: {session.device_type}</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <p className="text-xs font-bold text-slate-600">Route &amp; Vehicle Interest</p>
            <p className="mt-1 text-sm font-extrabold text-slate-900">
              {session.interested_origin
                ? `${session.interested_origin} → ${session.interested_destination || '—'}`
                : 'None yet'}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {cat?.name || session.interested_trip_type || '—'}
              {session.last_calculated_fare
                ? ` • ₹${Number(session.last_calculated_fare).toLocaleString('en-IN')}`
                : ''}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <p className="text-xs font-bold text-slate-600">Supplied Contact Details</p>
            <p className="mt-1 text-sm font-extrabold text-slate-900">
              {identity?.full_name || customer?.full_name || 'Anonymous Visitor'}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {identity?.phone || customer?.phone || 'No phone'} • {identity?.email || customer?.email || 'No email'}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <p className="text-xs font-bold text-slate-600">Conversion &amp; Attribution</p>
            {booking ? (
              <>
                <Link
                  href={`/admin/bookings/${booking.id}`}
                  className="mt-1 block text-base font-extrabold text-emerald-700 hover:underline"
                >
                  {booking.booking_reference} ({booking.status})
                </Link>
                <p className="mt-1 text-xs font-bold text-slate-700">
                  Revenue: ₹{Number(bookingSnap?.customer_payable || 0).toLocaleString('en-IN')}
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm font-bold text-amber-700">Not converted yet</p>
            )}
          </div>
        </div>

        {/* Consent Status Strip */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <span className="font-bold text-slate-600 block">Analytics Consent</span>
            <strong className="text-slate-900">{latestConsent('analytics')}</strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <span className="font-bold text-slate-600 block">Email Marketing Consent</span>
            <strong className="text-slate-900">{latestConsent('email_marketing')}</strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <span className="font-bold text-slate-600 block">WhatsApp Marketing Consent</span>
            <strong className="text-slate-900">{latestConsent('whatsapp_marketing')}</strong>
          </div>
        </div>

        {/* Pages & Events Timeline + Follow-up History */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-extrabold text-slate-900">Pages, Routes &amp; Events Timeline</h2>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {(eventsRes.data || []).length === 0 ? (
                <p className="text-xs text-slate-600">No events recorded.</p>
              ) : (
                (eventsRes.data || []).map((ev: any) => (
                  <div key={ev.id} className="p-2.5 rounded-xl border border-slate-100 bg-slate-50 text-xs flex justify-between gap-2">
                    <div>
                      <span className="font-bold text-blue-700">{ev.event_name}</span>
                      <span className="text-slate-700 ml-2">{ev.page_path}</span>
                      {ev.quoted_fare && (
                        <span className="ml-2 font-bold text-emerald-700">₹{Number(ev.quoted_fare).toLocaleString('en-IN')}</span>
                      )}
                    </div>
                    <span className="text-slate-600 shrink-0">{new Date(ev.occurred_at).toLocaleString('en-IN')}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-extrabold text-slate-900">Recovery Queue &amp; Follow-Up History</h2>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {(queueRes.data || []).map((q: any) => (
                <div key={q.id} className="p-2.5 rounded-xl border border-slate-200 text-xs flex justify-between gap-2">
                  <div>
                    <strong className="text-slate-900">
                      Step {q.step_number} ({q.channel})
                    </strong>
                    <div className="text-slate-600">{q.cancel_reason || `Scheduled: ${new Date(q.scheduled_for).toLocaleString('en-IN')}`}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 font-bold h-fit">
                    {q.status}
                  </span>
                </div>
              ))}
              {(logsRes.data || []).map((l: any) => (
                <div key={l.id} className="p-2.5 rounded-xl border border-emerald-200 bg-emerald-50/50 text-xs">
                  <strong>{l.provider_name}</strong> ({l.channel}) — {l.delivery_status}
                  <div className="text-slate-600">{l.error_detail || l.provider_message_id}</div>
                </div>
              ))}
              {(queueRes.data || []).length === 0 && (logsRes.data || []).length === 0 && (
                <p className="text-xs text-slate-600">No recovery follow-ups queued or logged.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </AdminShell>
  );
}

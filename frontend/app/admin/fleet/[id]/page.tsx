import Link from 'next/link';
import { notFound } from 'next/navigation';
import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';

export const dynamic = 'force-dynamic';

export default async function VehicleProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, currentUser } = await getAdminPageContext();

  const [{ data: vehicle, error }, { data: assignments }] = await Promise.all([
    supabase
      .from('actual_fleet')
      .select(`
        *,
        vehicle_variants ( id, variant_name, fuel_type, vehicle_models ( id, brand_name, model_name, vehicle_categories ( id, name ) ) ),
        vendors ( id, company_name, phone ),
        drivers ( id, full_name, phone ),
        vehicle_documents ( id, document_type, file_url, expiry_date, is_verified, created_at )
      `)
      .eq('id', id)
      .single(),
    supabase
      .from('fleet_assignments')
      .select('id, assigned_at, driver_allowance_payout, vendor_commission_payout, bookings(id, booking_reference, pickup_address, drop_address, pickup_datetime, status, fare_snapshots(customer_payable)), drivers(full_name)')
      .eq('fleet_id', id)
      .order('assigned_at', { ascending: false })
      .limit(25),
  ]);

  if (error || !vehicle) notFound();

  const model = vehicle.vehicle_variants?.vehicle_models;
  const docs = vehicle.vehicle_documents || [];

  return (
    <AdminShell user={currentUser}>
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <Link href="/admin/fleet" className="text-sm font-semibold text-blue-700 hover:underline">
                &larr; Back to Fleet
              </Link>
              <h1 className="text-2xl font-extrabold text-slate-900">
                {vehicle.registration_number || 'Unassigned Registration'}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase bg-blue-50 text-blue-700">
                {vehicle.status}
              </span>
            </div>
            <p className="text-sm text-slate-500 mt-1">
              {model?.brand_name} {model?.model_name} ({vehicle.vehicle_variants?.variant_name}) &bull;{' '}
              <span className="font-semibold text-slate-700">Fuel: {vehicle.vehicle_variants?.fuel_type || 'N/A'}</span> &bull;{' '}
              {model?.vehicle_categories?.name || 'Category N/A'} &bull;{' '}
              {vehicle.vendors ? `Vendor: ${vehicle.vendors.company_name}` : 'Company Owned'}
            </p>
          </div>
          <div className="text-sm text-slate-600">
            <div>Chassis: {vehicle.chassis_number || '—'}</div>
            <div>Default Driver: {vehicle.drivers ? `${vehicle.drivers.full_name} (${vehicle.drivers.phone})` : '—'}</div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="font-bold text-slate-900">Vehicle Documents (RC, Insurance, Permit, Fitness, PUC)</h2>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-bold">
              <tr>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Reference / URL</th>
                <th className="px-4 py-3">Expiry Date</th>
                <th className="px-4 py-3">Verified</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {docs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                    No documents uploaded for this vehicle yet.
                  </td>
                </tr>
              ) : (
                docs.map((d: any) => (
                  <tr key={d.id}>
                    <td className="px-4 py-3 font-bold text-slate-900">{d.document_type}</td>
                    <td className="px-4 py-3 text-slate-600 break-all">{d.file_url}</td>
                    <td className="px-4 py-3 text-slate-700">{d.expiry_date || '—'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                          d.is_verified ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {d.is_verified ? 'Verified' : 'Pending'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="font-bold text-slate-900">Assigned Trip History</h2>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-bold">
              <tr>
                <th className="px-4 py-3">Booking</th>
                <th className="px-4 py-3">Route</th>
                <th className="px-4 py-3">Driver</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Fare</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(assignments || []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                    No trips assigned to this vehicle yet.
                  </td>
                </tr>
              ) : (
                (assignments || []).map((a: any) => {
                  const bk = Array.isArray(a.bookings) ? a.bookings[0] : a.bookings;
                  const snap = bk?.fare_snapshots
                    ? Array.isArray(bk.fare_snapshots)
                      ? bk.fare_snapshots[0]
                      : bk.fare_snapshots
                    : null;
                  return (
                    <tr key={a.id}>
                      <td className="px-4 py-3 font-bold">
                        {bk ? (
                          <Link href={`/admin/bookings/${bk.id}`} className="text-blue-700 hover:underline">
                            {bk.booking_reference}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {bk?.pickup_address} &rarr; {bk?.drop_address || 'Local'}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{a.drivers?.full_name || '—'}</td>
                      <td className="px-4 py-3 uppercase text-xs font-bold">{bk?.status || '—'}</td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900">
                        ₹{Number(snap?.customer_payable || 0).toLocaleString()}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AdminShell>
  );
}

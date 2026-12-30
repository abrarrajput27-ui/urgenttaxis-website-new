import Link from 'next/link';
import { notFound } from 'next/navigation';
import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import { inferVehicleCategory, resolveVehicleCategoryImage } from '@/lib/data/vehicle-category-images';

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
  const trueCategory = inferVehicleCategory(model?.brand_name, model?.model_name, vehicle.vehicle_variants?.variant_name, model?.vehicle_categories?.name || 'Sedan');
  const categoryImg = resolveVehicleCategoryImage(trueCategory).image;
  const statusCls =
    vehicle.status === 'available'
      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
      : vehicle.status === 'booked' || vehicle.status === 'on_trip'
        ? 'bg-blue-100 text-blue-800 border-blue-300'
        : vehicle.status === 'maintenance'
          ? 'bg-amber-100 text-amber-800 border-amber-300'
          : 'bg-slate-200 text-slate-700 border-slate-300';

  return (
    <AdminShell user={currentUser}>
      <div className="space-y-4">
        {/* Modern Branded Vehicle Header Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link href="/admin/fleet" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 text-xs font-extrabold transition">
              &larr; Back to Fleet
            </Link>
            <span className={`px-3 py-1 rounded-full text-[11px] font-black uppercase border ${statusCls}`}>
              {vehicle.status}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-24 h-16 rounded-2xl bg-gradient-to-br from-blue-50 to-emerald-50 border border-blue-200/70 flex items-center justify-center shrink-0 p-1.5">
                <img src={categoryImg} alt={vehicle.registration_number || 'Vehicle'} className="w-full h-full object-contain drop-shadow-sm" />
              </div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-black text-blue-900 tracking-tight truncate">
                  {vehicle.registration_number || 'Unassigned Registration'}
                </h1>
                <p className="text-xs sm:text-sm font-bold text-slate-700 truncate">
                  {model?.brand_name} {model?.model_name}
                  {vehicle.vehicle_variants?.variant_name ? ` (${vehicle.vehicle_variants.variant_name})` : ''}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-indigo-50 text-indigo-800 border border-indigo-200">
                    {vehicle.vehicle_variants?.fuel_type || 'N/A'}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-slate-100 text-slate-700 border border-slate-200">
                    {model?.vehicle_categories?.name || trueCategory}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-800 border border-emerald-200">
                    {vehicle.vendors ? `Vendor: ${vehicle.vendors.company_name}` : 'Company Owned'}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-1 gap-2 sm:min-w-[230px] text-xs">
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2">
                <span className="block text-[9.5px] font-extrabold uppercase text-slate-500">Chassis Number</span>
                <span className="font-mono font-bold text-slate-900">{vehicle.chassis_number || '—'}</span>
              </div>
              <div className="rounded-xl bg-blue-50/60 border border-blue-200/80 px-3 py-2">
                <span className="block text-[9.5px] font-extrabold uppercase text-blue-700">Default Driver</span>
                {vehicle.drivers ? (
                  <a href={`tel:${String(vehicle.drivers.phone || '').replace(/[^+\d]/g, '')}`} className="font-extrabold text-slate-900 hover:text-blue-700 block truncate">
                    {vehicle.drivers.full_name} · <span className="font-mono text-blue-700">{vehicle.drivers.phone}</span>
                  </a>
                ) : (
                  <span className="font-bold text-slate-400">Unassigned</span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Vehicle Documents Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-slate-900">Vehicle Documents (RC, Insurance, Permit, Fitness, PUC)</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-black text-slate-700">
              {docs.length} uploaded
            </span>
          </div>
          {docs.length === 0 ? (
            <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 p-6 text-center text-xs font-semibold text-slate-500">
              No documents uploaded for this vehicle yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 text-xs">
              {docs.map((d: any) => (
                <div key={d.id} className="rounded-xl bg-slate-50/80 border border-slate-200 p-3 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-slate-900 uppercase text-[11px]">{String(d.document_type || '').replace(/_/g, ' ')}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase border ${d.is_verified ? 'bg-emerald-100 text-emerald-800 border-emerald-200' : 'bg-amber-100 text-amber-800 border-amber-200'}`}>
                      {d.is_verified ? 'Verified' : 'Pending'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Expiry: <strong className="font-mono text-slate-900">{d.expiry_date || 'Not Set'}</strong>
                  </div>
                  {d.file_url && (
                    <a href={d.file_url} target="_blank" rel="noopener noreferrer" className="text-[11px] font-extrabold text-blue-700 hover:underline truncate">
                      View Document &rarr;
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Assigned Trip History Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-slate-900">Assigned Trip History</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-black text-slate-700">
              {(assignments || []).length} trips
            </span>
          </div>
          {(assignments || []).length === 0 ? (
            <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 p-6 text-center text-xs font-semibold text-slate-500">
              No trips assigned to this vehicle yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 text-xs">
              {(assignments || []).map((a: any) => {
                const bk = Array.isArray(a.bookings) ? a.bookings[0] : a.bookings;
                const snap = bk?.fare_snapshots
                  ? Array.isArray(bk.fare_snapshots)
                    ? bk.fare_snapshots[0]
                    : bk.fare_snapshots
                  : null;
                return (
                  <div key={a.id} className="rounded-xl bg-slate-50/80 border border-slate-200 p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      {bk ? (
                        <Link href={`/admin/bookings/${bk.id}`} className="font-mono font-black text-blue-800 hover:underline">
                          {bk.booking_reference}
                        </Link>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                      <span className="px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase bg-white border border-slate-200 text-slate-700">
                        {bk?.status || '—'}
                      </span>
                    </div>
                    <div className="font-bold text-slate-800 truncate">
                      {bk?.pickup_address} &rarr; {bk?.drop_address || 'Local'}
                    </div>
                    <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-200/70">
                      <span className="text-slate-600 font-semibold truncate">{a.drivers?.full_name || '—'}</span>
                      <span className="font-mono font-black text-emerald-700">₹{Number(snap?.customer_payable || 0).toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AdminShell>
  );
}

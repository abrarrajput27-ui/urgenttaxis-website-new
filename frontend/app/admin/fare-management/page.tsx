import { redirect } from 'next/navigation';
import AdminShell from '@/components/admin/AdminShell';
import { getAdminPageContext } from '@/lib/auth/admin-page';
import WebsiteFareCalculator from '@/components/admin/WebsiteFareCalculator';
import CentralFareManager from '@/components/admin/CentralFareManager';

export const dynamic = 'force-dynamic';

export default async function FareManagementReviewPage() {
  const { supabase, currentUser } = await getAdminPageContext();

  if (!currentUser.roles.includes('super_admin') && !currentUser.roles.includes('admin')) {
    redirect('/admin/dashboard');
  }

  const [
    { data: categories },
    { data: oneWay },
    { data: roundTrip },
    { data: localPackages },
    { data: airport },
    { data: dynamicRules },
    { data: snapshots },
  ] = await Promise.all([
    supabase.from('vehicle_categories').select('id, name, slug, is_active').order('name'),
    supabase.from('pricing_one_way').select('*, vehicle_categories(name)').limit(50),
    supabase.from('pricing_round_trip').select('*, vehicle_categories(name)').limit(50),
    supabase.from('pricing_local_packages').select('*, vehicle_categories(name)').limit(50),
    supabase.from('pricing_airport_transfers').select('*, vehicle_categories(name)').limit(50),
    supabase.from('dynamic_pricing_rules').select('*').order('created_at', { ascending: false }).limit(25),
    supabase
      .from('fare_snapshots')
      .select('id, booking_id, customer_payable, base_fare, included_km, extra_km_rate, toll_tax, state_tax, created_at')
      .order('created_at', { ascending: false })
      .limit(20),
  ]);

  const tripTypeLogic = [
    {
      name: 'One Way Outstation',
      code: 'one_way',
      rule: 'Verified corridor fixed/distance fare; includes fuel, commercial AC cab, FASTag tolls, state permits, driver allowance & 5% inclusive GST.',
    },
    {
      name: 'Round Trip Outstation',
      code: 'round_trip',
      rule: 'Daily minimum 250 km/day garage-to-garage quota × per-km rate + daily driver allowance; tolls, state tax & parking payable at actuals.',
    },
    {
      name: 'Local Hourly Rental',
      code: 'local_rental',
      rule: 'Package-based city slabs (e.g. 4h/40km, 8h/80km, 12h/120km); extra km and extra hour rates apply beyond package limits.',
    },
    {
      name: 'Airport / Station Transfer',
      code: 'airport_transfer',
      rule: 'Zone/corridor transfer rate with 60 mins complimentary waiting & terminal arrival slip included.',
    },
  ];

  return (
    <AdminShell user={currentUser}>
      <div className="space-y-6 max-w-7xl mx-auto">
        <CentralFareManager canPublish={currentUser.roles.includes('super_admin')} />
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-5">
          <h1 className="text-xl font-extrabold text-amber-950">
            Website Trip Types &amp; Fare Calculation Logic (Read-Only Review)
          </h1>
          <p className="text-xs text-amber-900 mt-1">
            Displays all active website trip types and runs the live <code>/api/public/calculate-fare</code> engine. Tentative rates (Hatchback ₹12/km, Sedan ₹14/km, Ertiga ₹16/km, Crysta ₹24/km) remain locked against unapproved edits.
          </p>
        </div>

        {/* Interactive Website-Exact Fare Calculator */}
        <WebsiteFareCalculator categories={(categories || []).map((c: any) => ({ id: c.id, name: c.name }))} />

        {/* All Website Trip Types & Logic */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tripTypeLogic.map((tt) => (
            <div key={tt.code} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-1.5">
              <div className="flex items-center justify-between">
                <h2 className="font-extrabold text-blue-800 text-sm">{tt.name}</h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {tt.code}
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{tt.rule}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-bold uppercase text-slate-400">Categories</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">{(categories || []).length}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-bold uppercase text-slate-400">One-Way Rules</p>
            <p className="text-2xl font-extrabold text-blue-700 mt-1">{(oneWay || []).length}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-bold uppercase text-slate-400">Roundtrip Rules</p>
            <p className="text-2xl font-extrabold text-emerald-600 mt-1">{(roundTrip || []).length}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-bold uppercase text-slate-400">Local &amp; Airport</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">
              {(localPackages || []).length + (airport || []).length}
            </p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 font-bold text-slate-900 text-sm">
            Recent Fare Calculation Snapshots ({(snapshots || []).length}) • Dynamic Rules: {(dynamicRules || []).length}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500 font-bold">
                <tr>
                  <th className="px-4 py-2.5">Created</th>
                  <th className="px-4 py-2.5 text-right">Base Fare</th>
                  <th className="px-4 py-2.5 text-right">Included KM</th>
                  <th className="px-4 py-2.5 text-right">Extra/KM</th>
                  <th className="px-4 py-2.5 text-right">Toll + State</th>
                  <th className="px-4 py-2.5 text-right">Customer Payable</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(snapshots || []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                      No fare snapshots recorded yet.
                    </td>
                  </tr>
                ) : (
                  (snapshots || []).map((s: any) => (
                    <tr key={s.id}>
                      <td className="px-4 py-2.5 text-slate-600">{new Date(s.created_at).toLocaleString()}</td>
                      <td className="px-4 py-2.5 text-right">₹{Number(s.base_fare || 0).toLocaleString()}</td>
                      <td className="px-4 py-2.5 text-right">{s.included_km ?? '—'}</td>
                      <td className="px-4 py-2.5 text-right">{s.extra_km_rate ? `₹${s.extra_km_rate}` : '—'}</td>
                      <td className="px-4 py-2.5 text-right">
                        ₹{(Number(s.toll_tax || 0) + Number(s.state_tax || 0)).toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-slate-900">
                        ₹{Number(s.customer_payable || 0).toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AdminShell>
  );
}

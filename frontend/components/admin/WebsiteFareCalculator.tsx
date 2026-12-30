'use client';

import { useState } from 'react';
import ModernDateTimePicker from '@/components/admin/ModernDateTimePicker';

interface CategoryOption {
  id: string;
  name: string;
}

interface WebsiteFareCalculatorProps {
  categories: CategoryOption[];
  defaultOrigin?: string;
  defaultDestination?: string;
  defaultCategoryId?: string;
  defaultTripType?: string;
  onApplyFare?: (fare: {
    customerPayable: number;
    tokenAmount: number;
    balanceAmount: number;
    tripType: string;
    categoryId: string;
  }) => void;
}

const SERVICE_TABS = [
  { key: 'one_way', label: 'One Way' },
  { key: 'round_trip', label: 'Round Trip' },
  { key: 'airport_transfer', label: 'Airport Transfer' },
  { key: 'railway_transfer', label: 'Railway Transfer' },
  { key: 'local_rental', label: 'Local Rental' },
] as const;

export default function WebsiteFareCalculator({
  categories,
  defaultOrigin = 'Ghaziabad',
  defaultDestination = 'Nainital',
  defaultCategoryId,
  defaultTripType = 'one_way',
  onApplyFare,
}: WebsiteFareCalculatorProps) {
  const mapTripType = (t: string) =>
    t === 'local'
      ? 'local_rental'
      : t === 'airport'
      ? 'airport_transfer'
      : t === 'railway'
      ? 'railway_transfer'
      : t || 'one_way';

  const [serviceType, setServiceType] = useState<string>(mapTripType(defaultTripType));
  const [categoryId, setCategoryId] = useState<string>(defaultCategoryId || categories[0]?.id || '');
  const [origin, setOrigin] = useState(defaultOrigin);
  const [destination, setDestination] = useState(defaultDestination);
  const [actualDistanceKm, setActualDistanceKm] = useState('280');
  const [numberOfDays, setNumberOfDays] = useState('2');
  const [numberOfNights, setNumberOfNights] = useState('1');
  const [durationHours, setDurationHours] = useState('8');
  const [pickupDateTime, setPickupDateTime] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<any | null>(null);

  const handleCalculate = async () => {
    setLoading(true);
    setErrorMsg(null);
    setResult(null);
    try {
      const selectedCatName = categories.find((c) => c.id === categoryId)?.name || categoryId;
      const res = await fetch('/api/public/calculate-fare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceType,
          categoryId: selectedCatName,
          origin: origin.trim(),
          destination: destination.trim(),
          pickupAddress: origin.trim(),
          dropAddress: destination.trim(),
          actualDistanceKm: Number(actualDistanceKm || 0),
          numberOfDays: Number(numberOfDays || 1),
          numberOfNights: Number(numberOfNights || 0),
          durationHours: Number(durationHours || 8),
          pickupDateTime: pickupDateTime || new Date().toISOString(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.fare) {
        setErrorMsg(json.message || 'Fare on request or route rule not configured for these parameters.');
        return;
      }
      setResult(json.fare);
    } catch {
      setErrorMsg('Failed to reach website fare calculation API.');
    } finally {
      setLoading(false);
    }
  };

  const gstAmount = result
    ? (result.taxBreakdown?.gstAmount ?? Math.round((Number(result.customerPayable || 0) * 0.05) / 1.05))
    : 0;

  return (
    <div className="bg-white border border-blue-200 rounded-2xl overflow-hidden shadow-sm">
      <div className="px-5 py-3.5 bg-gradient-to-r from-blue-700 to-emerald-600 text-white flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold tracking-tight">Website-Exact Fare Calculator</h3>
          <p className="text-[11px] text-blue-100">
            Powered by live <code>/api/public/calculate-fare</code> — identical to urgenttaxis.com
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {SERVICE_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setServiceType(t.key)}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                serviceType === t.key ? 'bg-white text-blue-800 shadow-xs' : 'bg-white/15 text-white hover:bg-white/25'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-3.5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div>
            <label className="block font-bold text-slate-600 mb-1">Vehicle Category</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-600 mb-1">Origin / Pickup</label>
            <input
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-2.5 py-2"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-600 mb-1">Destination / Drop</label>
            <input
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-2.5 py-2"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-600 mb-1">Distance (KM)</label>
            <input
              type="number"
              min="0"
              value={actualDistanceKm}
              onChange={(e) => setActualDistanceKm(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-2.5 py-2"
            />
          </div>
          {serviceType === 'round_trip' ? (
            <>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Days / Nights</label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min="1"
                    value={numberOfDays}
                    onChange={(e) => setNumberOfDays(e.target.value)}
                    placeholder="Days"
                    className="w-1/2 border border-slate-300 rounded-lg px-2 py-2"
                  />
                  <input
                    type="number"
                    min="0"
                    value={numberOfNights}
                    onChange={(e) => setNumberOfNights(e.target.value)}
                    placeholder="Nights"
                    className="w-1/2 border border-slate-300 rounded-lg px-2 py-2"
                  />
                </div>
              </div>
            </>
          ) : serviceType === 'local_rental' ? (
            <div>
              <label className="block font-bold text-slate-600 mb-1">Hours</label>
              <input
                type="number"
                min="1"
                value={durationHours}
                onChange={(e) => setDurationHours(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-2"
              />
            </div>
          ) : (
            <div className="sm:col-span-2">
              <ModernDateTimePicker
                date={pickupDateTime ? pickupDateTime.slice(0, 10) : ''}
                time={pickupDateTime && pickupDateTime.includes('T') ? pickupDateTime.slice(11, 16) : '09:00'}
                onDateChange={(d) => setPickupDateTime(`${d}T${pickupDateTime && pickupDateTime.includes('T') ? pickupDateTime.slice(11, 16) : '09:00'}`)}
                onTimeChange={(t) => setPickupDateTime(`${pickupDateTime ? pickupDateTime.slice(0, 10) : new Date().toISOString().slice(0, 10)}T${t}`)}
                dateLabel="Pickup Date"
                timeLabel="Time"
              />
            </div>
          )}
          <div className="flex items-end">
            <button
              type="button"
              disabled={loading}
              onClick={handleCalculate}
              className="w-full py-2 px-3 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-extrabold disabled:opacity-50"
            >
              {loading ? 'Calculating...' : 'Calculate Fare'}
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold p-3 rounded-xl">
            {errorMsg}
          </div>
        )}

        {result && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold uppercase text-[10px]">
                  {result.pricingMode || serviceType}
                </span>
                <span className="ml-2 font-semibold text-slate-600">
                  Actual: {result.actualKm} km • Billable: {result.billableKm} km (Min: {result.guaranteedMinKm} km)
                </span>
              </div>
              {onApplyFare && (
                <button
                  type="button"
                  onClick={() =>
                    onApplyFare({
                      customerPayable: Number(result.customerPayable || 0),
                      tokenAmount: Number(result.tokenAmount || 0),
                      balanceAmount: Number(result.balanceAmount || 0),
                      tripType:
                        serviceType === 'local_rental'
                          ? 'local'
                          : serviceType === 'airport_transfer'
                            ? 'airport'
                            : serviceType,
                      categoryId,
                    })
                  }
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold"
                >
                  Apply to Booking
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white p-3 rounded-lg border border-slate-200">
                <div className="text-slate-400 font-bold uppercase text-[10px]">Customer Payable</div>
                <div className="text-lg font-black text-blue-700">
                  ₹{Number(result.customerPayable || 0).toLocaleString('en-IN')}
                </div>
                <div className="text-[10px] text-slate-500">Incl. 5% GST (₹{gstAmount})</div>
              </div>
              <div className="bg-white p-3 rounded-lg border border-slate-200">
                <div className="text-slate-400 font-bold uppercase text-[10px]">30% Advance Token</div>
                <div className="text-lg font-black text-emerald-600">
                  ₹{Number(result.tokenAmount || 0).toLocaleString('en-IN')}
                </div>
              </div>
              <div className="bg-white p-3 rounded-lg border border-slate-200">
                <div className="text-slate-400 font-bold uppercase text-[10px]">70% Driver Balance</div>
                <div className="text-lg font-black text-slate-900">
                  ₹{Number(result.balanceAmount || 0).toLocaleString('en-IN')}
                </div>
              </div>
              <div className="bg-white p-3 rounded-lg border border-slate-200">
                <div className="text-slate-400 font-bold uppercase text-[10px]">Driver / Night / Surge</div>
                <div className="font-bold text-slate-800 mt-1">
                  ₹{Number(result.driverAllowance || 0)} / ₹{Number(result.nightCharge || 0)} / ₹
                  {Number(result.dynamicSurgeAmount || 0)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-emerald-50/60 border border-emerald-200 rounded-lg p-3">
                <div className="font-bold text-emerald-800 uppercase text-[10px] mb-1">Included Charges</div>
                <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                  {(result.includedCharges || []).map((c: string) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </div>
              <div className="bg-amber-50/60 border border-amber-200 rounded-lg p-3">
                <div className="font-bold text-amber-900 uppercase text-[10px] mb-1">Excluded Charges</div>
                <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                  {(result.excludedCharges || []).map((c: string) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

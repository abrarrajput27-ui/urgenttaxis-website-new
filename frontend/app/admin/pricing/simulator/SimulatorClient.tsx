'use client';

import { useState } from 'react';
import ModernDateTimePicker from '@/components/admin/ModernDateTimePicker';
import {
  PricingOneWay,
  PricingRoundTrip,
  PricingLocalPackage,
  PricingAirportTransfer,
  DynamicPricingRule,
  VehicleCategory,
  Route,
  Location,
} from '@/types/database';

interface SimulatorClientProps {
  oneWayRules: PricingOneWay[];
  roundTripRules: PricingRoundTrip[];
  localPackages: PricingLocalPackage[];
  airportTransfers: PricingAirportTransfer[];
  dynamicRules: DynamicPricingRule[];
  categories: VehicleCategory[];
  routes: Route[];
  locations: Location[];
}

interface AuthoritativeQuoteResult {
  serviceType: string;
  categoryId: string;
  actualKm: number;
  guaranteedMinKm: number;
  billableKm: number;
  includedKm: number;
  extraKm: number;
  numberOfDays: number;
  numberOfNights: number;
  baseFare: number;
  distanceCharge: number;
  driverAllowance: number;
  nightCharge: number;
  dynamicSurgeAmount: number;
  automaticFare: number;
  customerPayable: number;
  tokenAmount: number;
  balanceAmount: number;
  pricingMode: string;
  includedCharges: string[];
  excludedCharges: string[];
  calculatedAt: string;
  baseVehicleFare?: number;
  configVersion?: string;
  demandSurge?: {
    tierLabel: string;
    adjustmentPercent: number;
    surgeAmount: number;
    precedenceReason?: string;
  };
  taxBreakdown?: {
    gstPercent: number;
    gstAmount: number;
  };
}

export default function SimulatorClient({
  localPackages,
  categories,
  routes,
  locations,
}: SimulatorClientProps) {
  const [serviceType, setServiceType] = useState<'one_way' | 'round_trip' | 'local_rental' | 'airport_transfer'>('one_way');

  const [routeId, setRouteId] = useState(routes[0]?.id || '');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || '');
  const [packageId, setPackageId] = useState(localPackages[0]?.id || '8h80km');
  const [airportLocId, setAirportLocId] = useState(locations.find((l) => l.location_type === 'airport')?.id || locations[0]?.id || '');
  const [cityZoneLocId, setCityZoneLocId] = useState(locations.find((l) => l.location_type === 'city')?.id || locations[0]?.id || '');

  const [actualDistanceKm, setActualDistanceKm] = useState(210);
  const [numberOfDays, setNumberOfDays] = useState(3);
  const [numberOfNights, setNumberOfNights] = useState(2);
  const [durationHours, setDurationHours] = useState(8);
  const [pickupDateTime, setPickupDateTime] = useState('2026-12-16T10:00');

  const [loading, setLoading] = useState(false);
  const [simulationResult, setSimulationResult] = useState<AuthoritativeQuoteResult | null>(null);
  const [noRuleError, setNoRuleError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleRunSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    setSimulationResult(null);
    setNoRuleError(null);
    setValidationError(null);
    setLoading(true);

    try {
      const selectedCat = categories.find((c) => c.id === categoryId);
      const selectedRoute = routes.find((r) => r.id === routeId);
      const selectedAirport = locations.find((l) => l.id === airportLocId);
      const selectedZone = locations.find((l) => l.id === cityZoneLocId);

      const origin =
        serviceType === 'airport_transfer'
          ? selectedAirport?.name || selectedAirport?.city || 'Delhi IGI Airport'
          : selectedRoute?.origin?.name || 'Delhi NCR';
      const destination =
        serviceType === 'airport_transfer'
          ? selectedZone?.name || selectedZone?.city || 'Ghaziabad'
          : selectedRoute?.destination?.name || 'Haridwar';

      const res = await fetch('/api/public/calculate-fare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceType,
          categoryId: selectedCat?.slug || selectedCat?.name || categoryId,
          routeId: serviceType === 'one_way' ? routeId : undefined,
          packageId: serviceType === 'local_rental' ? packageId : undefined,
          airportLocationId: serviceType === 'airport_transfer' ? airportLocId : undefined,
          cityZoneLocationId: serviceType === 'airport_transfer' ? cityZoneLocId : undefined,
          origin,
          destination,
          pickupAddress: origin,
          dropAddress: destination,
          actualDistanceKm,
          numberOfDays,
          numberOfNights,
          durationHours,
          pickupDateTime: pickupDateTime ? new Date(pickupDateTime).toISOString() : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data?.success || !data?.fare) {
        setNoRuleError(data?.message || 'Authoritative fare calculation unavailable for these parameters.');
        return;
      }
      setSimulationResult(data.fare as AuthoritativeQuoteResult);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Simulation failed.';
      setValidationError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Admin Pricing Simulator (Authoritative Engine)</h1>
        <p className="text-xs text-slate-600 mt-1">
          Powered directly by <code>/api/public/calculate-fare</code> and the Master Fare Engine so results match Main Admin and customer checkout identically.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-xl">
          <h2 className="text-sm font-bold uppercase tracking-wider text-amber-700 border-b border-slate-200 pb-3">
            Simulation Control Inputs
          </h2>

          {validationError && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-600 text-xs p-3 rounded-lg">
              {validationError}
            </div>
          )}

          <form onSubmit={handleRunSimulation} className="space-y-4 text-xs">
            <div>
              <label className="block text-slate-600 font-semibold mb-1">Service Type</label>
              <select
                value={serviceType}
                onChange={(e) => setServiceType(e.target.value as 'one_way' | 'round_trip' | 'local_rental' | 'airport_transfer')}
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:border-blue-600 font-semibold"
              >
                <option value="one_way">One-Way Outstation</option>
                <option value="round_trip">Round-Trip Outstation</option>
                <option value="local_rental">Local Hourly Rental</option>
                <option value="airport_transfer">Airport / Railway Transfer</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-600 font-semibold mb-1">Vehicle Category</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:border-blue-600"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {serviceType === 'one_way' && (
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Select Corridor Route</label>
                <select
                  value={routeId}
                  onChange={(e) => setRouteId(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:border-blue-600"
                >
                  {routes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.origin?.name} → {r.destination?.name} ({r.estimated_distance_km} KM)
                    </option>
                  ))}
                </select>
              </div>
            )}

            {serviceType === 'local_rental' && (
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Select Rental Package</label>
                <select
                  value={packageId}
                  onChange={(e) => setPackageId(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:border-blue-600"
                >
                  {localPackages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.package_name} - ₹{p.package_price}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {serviceType === 'airport_transfer' && (
              <>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Airport Location</label>
                  <select
                    value={airportLocId}
                    onChange={(e) => setAirportLocId(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:border-blue-600"
                  >
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} ({l.city})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">City Zone Location</label>
                  <select
                    value={cityZoneLocId}
                    onChange={(e) => setCityZoneLocId(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:border-blue-600"
                  >
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} ({l.city})
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <div>
              <label className="block text-slate-600 font-semibold mb-1">Actual Distance (KM)</label>
              <input
                type="number"
                required
                min="0"
                value={actualDistanceKm}
                onChange={(e) => setActualDistanceKm(Number(e.target.value))}
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-900 font-mono focus:outline-none focus:border-blue-600"
              />
            </div>

            {serviceType === 'round_trip' && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Number of Days</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={numberOfDays}
                    onChange={(e) => setNumberOfDays(Number(e.target.value))}
                    className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-900 font-mono focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Number of Nights</label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={numberOfNights}
                    onChange={(e) => setNumberOfNights(Number(e.target.value))}
                    className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-900 font-mono focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>
            )}

            {serviceType === 'local_rental' && (
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Actual Duration (Hours)</label>
                <input
                  type="number"
                  required
                  min="1"
                  step="0.5"
                  value={durationHours}
                  onChange={(e) => setDurationHours(Number(e.target.value))}
                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-900 font-mono focus:outline-none focus:border-blue-600"
                />
              </div>
            )}

            <div>
              <ModernDateTimePicker
                date={pickupDateTime ? pickupDateTime.slice(0, 10) : ''}
                time={pickupDateTime && pickupDateTime.includes('T') ? pickupDateTime.slice(11, 16) : '09:00'}
                onDateChange={(d) => setPickupDateTime(`${d}T${pickupDateTime && pickupDateTime.includes('T') ? pickupDateTime.slice(11, 16) : '09:00'}`)}
                onTimeChange={(t) => setPickupDateTime(`${pickupDateTime ? pickupDateTime.slice(0, 10) : new Date().toISOString().slice(0, 10)}T${t}`)}
                dateLabel="Target Pickup Date"
                timeLabel="Pickup Time"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-[#1e1b4b] hover:bg-[#312e81] text-white font-bold rounded-lg transition-colors cursor-pointer text-xs mt-2 disabled:opacity-50"
            >
              {loading ? 'Calculating...' : '▶ Run Authoritative Simulation'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 space-y-6">
          {noRuleError && (
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-6 text-center space-y-2 shadow-xl">
              <span className="text-amber-700 text-2xl font-bold block">⚠️ Fare Unavailable</span>
              <p className="text-xs text-slate-700 max-w-md mx-auto leading-relaxed">
                {noRuleError}
              </p>
              <p className="text-[11px] text-slate-500 font-mono">
                System safely blocked fare generation. No fabricated or guessed fare returned.
              </p>
            </div>
          )}

          {!simulationResult && !noRuleError && (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-slate-500 text-xs shadow-xl">
              Select simulation parameters on the left and click &quot;Run Authoritative Simulation&quot; to inspect the live Master Fare Engine result.
            </div>
          )}

          {simulationResult && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <span className="text-[10px] uppercase tracking-wider font-mono bg-amber-500/10 text-amber-700 px-2 py-0.5 rounded border border-amber-500/20">
                    {simulationResult.serviceType.replace('_', ' ')} Quotation
                  </span>
                  <h3 className="text-lg font-bold text-slate-900 mt-1">Authoritative Fare Breakdown</h3>
                  {simulationResult.configVersion && (
                    <p className="text-[11px] font-mono text-slate-500">Config Version: {simulationResult.configVersion}</p>
                  )}
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-600 uppercase block font-semibold">Total Payable Fare</span>
                  <span className="text-2xl font-black text-emerald-700 font-mono">₹{simulationResult.customerPayable.toFixed(2)}</span>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between py-1 border-b border-slate-200">
                  <span className="text-slate-700">Base Vehicle Fare</span>
                  <span className="font-mono text-slate-900 font-semibold">₹{(simulationResult.baseVehicleFare ?? simulationResult.baseFare).toFixed(2)}</span>
                </div>
                {simulationResult.demandSurge && (
                  <div className="flex items-center justify-between py-1 border-b border-slate-200 text-cyan-700">
                    <span>Demand Surge ({simulationResult.demandSurge.tierLabel}: +{simulationResult.demandSurge.adjustmentPercent}%)</span>
                    <span className="font-mono font-bold">+₹{simulationResult.demandSurge.surgeAmount.toFixed(2)}</span>
                  </div>
                )}
                {simulationResult.taxBreakdown && (
                  <div className="flex items-center justify-between py-1 border-b border-slate-200">
                    <span className="text-slate-700">GST ({simulationResult.taxBreakdown.gstPercent}%)</span>
                    <span className="font-mono text-slate-900 font-semibold">₹{simulationResult.taxBreakdown.gstAmount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between py-1 border-b border-slate-200">
                  <span className="text-slate-700">30% Advance / 70% Balance</span>
                  <span className="font-mono text-slate-900 font-semibold">₹{simulationResult.tokenAmount} / ₹{simulationResult.balanceAmount}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-3 text-xs">
                <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-1">
                  <span className="text-[10px] uppercase font-bold text-emerald-700 block">✓ Included Items</span>
                  <ul className="space-y-0.5 text-slate-700 text-[11px]">
                    {simulationResult.includedCharges.map((inc, i) => (
                      <li key={i}>• {inc}</li>
                    ))}
                  </ul>
                </div>

                <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-1">
                  <span className="text-[10px] uppercase font-bold text-amber-700 block">✗ Excluded (Payable at Actuals)</span>
                  <ul className="space-y-0.5 text-slate-600 text-[11px]">
                    {simulationResult.excludedCharges.map((exc, i) => (
                      <li key={i}>• {exc}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

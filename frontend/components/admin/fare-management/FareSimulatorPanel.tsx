'use client';

import WebsiteFareCalculator from '@/components/admin/WebsiteFareCalculator';
import ModernDateTimePicker from '@/components/admin/ModernDateTimePicker';
import type { DemandSurgeResult, TaxAndPaymentBreakdown } from '@/lib/pricing/demand-surge';

export interface SimResultData {
  surge: DemandSurgeResult;
  breakdown: TaxAndPaymentBreakdown;
  authoritative?: {
    configVersion: string;
    finalFare: number;
    tokenAmount: number;
    balanceAmount: number;
    baseVehicleFare: number;
    applicableBaseRate: number;
    tollAmount: number;
    stateTaxAmount: number;
    route: { distanceKm: number; isVerifiedCorridor: boolean };
    applicablePricingRule: { precedenceReason: string };
  };
}

interface FareSimulatorPanelProps {
  simServiceType: 'one_way' | 'round_trip' | 'airport_transfer' | 'railway_transfer' | 'local_rental';
  onChangeServiceType: (v: 'one_way' | 'round_trip' | 'airport_transfer' | 'railway_transfer' | 'local_rental') => void;
  simCategory: string;
  onChangeCategory: (v: string) => void;
  simPickup: string;
  onChangePickup: (v: string) => void;
  simDrop: string;
  onChangeDrop: (v: string) => void;
  simDistanceKm: number;
  onChangeDistanceKm: (v: number) => void;
  simDays: number;
  onChangeDays: (v: number) => void;
  simDiscount: number;
  onChangeDiscount: (v: number) => void;
  simDate: string;
  onChangeDate: (v: string) => void;
  vehicleRates: Array<{ categoryKey: string; label: string; perKmRate: number }>;
  simResult: SimResultData | null;
  onSimulate: () => void;
  categories: Array<{ id: string; name: string }>;
}

export default function FareSimulatorPanel({
  simServiceType,
  onChangeServiceType,
  simCategory,
  onChangeCategory,
  simPickup,
  onChangePickup,
  simDrop,
  onChangeDrop,
  simDistanceKm,
  onChangeDistanceKm,
  simDays,
  onChangeDays,
  simDiscount,
  onChangeDiscount,
  simDate,
  onChangeDate,
  vehicleRates,
  simResult,
  onSimulate,
  categories,
}: FareSimulatorPanelProps) {
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">
            Draft &amp; Config Fare Simulator
          </h3>
          <p className="text-xs text-slate-500">
            Simulates exact fare using the current in-editor configuration (including unsaved draft changes).
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-6 gap-3 text-xs">
          <label className="block">
            <span className="font-bold text-slate-700">Service Type</span>
            <select
              value={simServiceType}
              onChange={(e) => onChangeServiceType(e.target.value as any)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
            >
              <option value="one_way">One-Way Outstation</option>
              <option value="round_trip">Round-Trip Outstation</option>
              <option value="airport_transfer">Airport Transfer</option>
              <option value="railway_transfer">Railway Transfer</option>
              <option value="local_rental">Local Rental (8h/80km)</option>
            </select>
          </label>
          <label className="block">
            <span className="font-bold text-slate-700">Vehicle</span>
            <select
              value={simCategory}
              onChange={(e) => onChangeCategory(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
            >
              {vehicleRates.map((v) => (
                <option key={v.categoryKey} value={v.categoryKey}>
                  {v.label} (₹{v.perKmRate}/km)
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="font-bold text-slate-700">Origin</span>
            <input
              type="text"
              value={simPickup}
              onChange={(e) => onChangePickup(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
            />
          </label>
          <label className="block">
            <span className="font-bold text-slate-700">Destination</span>
            <input
              type="text"
              value={simDrop}
              onChange={(e) => onChangeDrop(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
            />
          </label>
          <label className="block">
            <span className="font-bold text-slate-700">Distance (km)</span>
            <input
              type="number"
              value={simDistanceKm}
              onChange={(e) => onChangeDistanceKm(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
            />
          </label>
          <label className="block">
            <span className="font-bold text-slate-700">Days / Discount (₹)</span>
            <div className="mt-1 flex gap-1.5">
              <input
                type="number"
                min={1}
                value={simDays}
                onChange={(e) => onChangeDays(Number(e.target.value))}
                title="Days (Round-Trip)"
                className="w-1/2 rounded-lg border border-slate-200 px-2 py-1.5"
              />
              <input
                type="number"
                value={simDiscount}
                onChange={(e) => onChangeDiscount(Number(e.target.value))}
                title="Special Discount (INR)"
                className="w-1/2 rounded-lg border border-slate-200 px-2 py-1.5"
              />
            </div>
          </label>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[260px]">
            <ModernDateTimePicker
              date={simDate ? simDate.slice(0, 10) : ''}
              time={simDate && simDate.includes('T') ? simDate.slice(11, 16) : '09:00'}
              onDateChange={(d) => onChangeDate(`${d}T${simDate && simDate.includes('T') ? simDate.slice(11, 16) : '09:00'}`)}
              onTimeChange={(t) => onChangeDate(`${simDate ? simDate.slice(0, 10) : new Date().toISOString().slice(0, 10)}T${t}`)}
              dateLabel="Travel Date"
              timeLabel="Time"
            />
          </div>
          <button
            type="button"
            onClick={onSimulate}
            className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
          >
            Simulate Exact Fare
          </button>
        </div>

        {simResult && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-xl border border-blue-200 bg-blue-50/50 p-4 text-xs">
            <div className="space-y-1">
              <p>
                <strong>Route Classification:</strong> {simResult.surge.demandCategory}{' '}
                {simResult.surge.matchedDestination ? `(${simResult.surge.matchedDestination})` : ''}
              </p>
              {simResult.surge.originType && simResult.surge.destinationType && (
                <p>
                  <strong>Place Types &amp; Precedence:</strong> {simResult.surge.originCanonical} (
                  {simResult.surge.originType}) → {simResult.surge.destinationCanonical} (
                  {simResult.surge.destinationType}) • {simResult.surge.precedenceMatched}
                </p>
              )}
              {simResult.surge.classificationReason && (
                <p>
                  <strong>Classification Reason:</strong> {simResult.surge.classificationReason}
                  {simResult.surge.ruleOrRegistryId ? ` [${simResult.surge.ruleOrRegistryId}]` : ''}
                </p>
              )}
              <p>
                <strong>Matrix &amp; Tier Selected:</strong> {simResult.surge.tierLabel} (
                <strong>+{simResult.surge.adjustmentPercent}%</strong>)
              </p>
              <p>
                <strong>Direction &amp; Date:</strong> {simResult.surge.journeyDirection} (
                {simResult.surge.weekdayName}, {simResult.surge.travelDateIST})
              </p>
              {simResult.authoritative && (
                <>
                  <p>
                    <strong>Distance &amp; Base Rate:</strong> {simResult.authoritative.route.distanceKm} km • ₹
                    {simResult.authoritative.applicableBaseRate}/km (Base ₹
                    {simResult.authoritative.baseVehicleFare.toLocaleString('en-IN')})
                  </p>
                  <p>
                    <strong>Rule Explanation:</strong>{' '}
                    {simResult.authoritative.applicablePricingRule.precedenceReason}
                  </p>
                </>
              )}
              <p>
                <strong>Config Version:</strong>{' '}
                {simResult.authoritative?.configVersion ?? simResult.surge.configVersion}
              </p>
            </div>
            <div className="space-y-1 font-semibold">
              <p>Surge Adjustment: +₹{simResult.surge.surgeAmount.toLocaleString('en-IN')}</p>
              {simResult.authoritative && (
                <p>
                  Tolls &amp; State Tax: ₹
                  {(simResult.authoritative.tollAmount + simResult.authoritative.stateTaxAmount).toLocaleString('en-IN')}{' '}
                  (Toll ₹{simResult.authoritative.tollAmount} + State ₹{simResult.authoritative.stateTaxAmount})
                </p>
              )}
              <p>
                GST ({simResult.breakdown.gstPercent}%): ₹
                {simResult.breakdown.gstAmount.toLocaleString('en-IN')}
              </p>
              <p className="text-sm font-extrabold text-blue-900">
                Final Customer Payable: ₹
                {(simResult.authoritative?.finalFare ?? simResult.breakdown.finalPayable).toLocaleString('en-IN')}
              </p>
              <p className="text-emerald-700">
                Advance ({simResult.breakdown.advancePercent}%): ₹
                {(simResult.authoritative?.tokenAmount ?? simResult.breakdown.advancePayable).toLocaleString('en-IN')}{' '}
                • Balance ({simResult.breakdown.balancePercent}%): ₹
                {(simResult.authoritative?.balanceAmount ?? simResult.breakdown.balancePayable).toLocaleString('en-IN')}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Live Published Website-Exact Fare Calculator (loaded lazily with this tab) */}
      <WebsiteFareCalculator categories={categories} />
    </div>
  );
}

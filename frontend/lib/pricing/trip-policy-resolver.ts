export type ResolvedTripCategory =
  | 'one_way'
  | 'round_trip'
  | 'local_rental'
  | 'airport_transfer'
  | 'railway_transfer';

export interface TripPolicyResult {
  tripCategory: ResolvedTripCategory;
  label: string;
  inclusions: string[];
  exclusions: string[];
  terms: string[];
}

export function normalizeTripCategory(rawTripType?: string | null): ResolvedTripCategory {
  const raw = String(rawTripType || 'one_way').toLowerCase().trim();
  if (raw.includes('round')) return 'round_trip';
  if (raw.includes('local') || raw.includes('rental')) return 'local_rental';
  if (raw.includes('airport')) return 'airport_transfer';
  if (raw.includes('railway') || raw.includes('station')) return 'railway_transfer';
  return 'one_way';
}

/**
 * Single source of truth for trip-wise fare inclusions, exclusions, and terms
 * across Website Quotation, Admin Quotation, Confirmed Booking, and Final Invoice.
 */
export function resolveTripPolicy(
  rawTripType?: string | null,
  gstAmount: number = 0
): TripPolicyResult {
  const tripCategory = normalizeTripCategory(rawTripType);
  const gstLabel = gstAmount > 0 ? `GST (5% - ₹${gstAmount.toLocaleString('en-IN')})` : 'Applicable GST (5%)';

  switch (tripCategory) {
    case 'round_trip':
      return {
        tripCategory,
        label: 'Roundtrip Outstation',
        inclusions: [
          'Commercial AC vehicle hire with verified professional chauffeur',
          'Minimum 250 km/day daily travel quota (garage-to-garage)',
          `Driver daily allowance & ${gstLabel} included`,
        ],
        exclusions: [
          'FASTag Highway Toll Taxes & State Border Entry Taxes paid at actuals',
          'Airport / Hotel / Monument parking tickets payable at actuals',
          'Extra kilometres beyond 250 km/day & driver night allowance (₹300/night, 10 PM – 6 AM)',
        ],
        terms: [
          '250 km/day minimum billing applies for all roundtrip outstation journeys.',
          'Highway tolls, state/border taxes, and parking are payable at actuals.',
          'Remaining 70% balance is payable directly to the assigned driver at trip completion.',
        ],
      };

    case 'local_rental':
      return {
        tripCategory,
        label: 'Local Rental Package',
        inclusions: [
          'Selected local rental package hours and kilometres included',
          'Unlimited local city stops within package limits',
          `Chauffeur daily allowance, fuel & ${gstLabel} included`,
        ],
        exclusions: [
          'Highway toll taxes, state border taxes, and parking charges paid at actuals',
          'Extra hours and extra kilometres beyond selected rental package limits',
          'Driver night allowance (₹300/night between 10:00 PM and 06:00 AM)',
        ],
        terms: [
          'Time and kilometres are calculated garage-to-garage as per selected local package.',
          'Extra hours/km beyond package limits are billed at published category rates.',
          'Remaining 70% balance is payable directly to the assigned driver at trip completion.',
        ],
      };

    case 'airport_transfer':
      return {
        tripCategory,
        label: 'Airport Transfer',
        inclusions: [
          'Direct airport terminal pickup or drop with verified chauffeur',
          '60 minutes complimentary flight arrival waiting time',
          `${gstLabel} & chauffeur allowance included`,
        ],
        exclusions: [
          'Airport parking / terminal entry fees & FASTag tolls paid at actuals',
          'Waiting charges beyond 60 minutes complimentary flight arrival window',
          'Extra kilometres or off-corridor detours beyond direct airport route',
        ],
        terms: [
          '60 minutes complimentary waiting applies from actual flight landing time.',
          'Airport parking/entry tickets and tolls are payable at actuals unless explicitly bundled.',
          'Remaining 70% balance is payable directly to the assigned driver at trip completion.',
        ],
      };

    case 'railway_transfer':
      return {
        tripCategory,
        label: 'Railway Station Transfer',
        inclusions: [
          'Direct railway station pickup or drop with verified chauffeur',
          '30 minutes complimentary train arrival waiting time',
          `${gstLabel} & chauffeur allowance included`,
        ],
        exclusions: [
          'Railway station parking / entry fees & FASTag tolls paid at actuals',
          'Waiting charges beyond 30 minutes complimentary grace period',
          'Extra kilometres or off-corridor stops beyond direct station route',
        ],
        terms: [
          '30 minutes complimentary waiting applies from scheduled pickup/train arrival.',
          'Station parking and applicable tolls are payable at actuals.',
          'Remaining 70% balance is payable directly to the assigned driver at trip completion.',
        ],
      };

    case 'one_way':
    default:
      return {
        tripCategory: 'one_way',
        label: 'One-Way Outstation',
        inclusions: [
          'Commercial AC vehicle hire with verified professional chauffeur',
          'Fuel expenses for the complete booked corridor itinerary',
          'Applicable National & State Highway FASTag toll charges included',
          `Applicable inter-state border/state permits, chauffeur allowance & ${gstLabel} included`,
        ],
        exclusions: [
          'Airport / Railway station parking charges (payable at actuals if incurred)',
          'Extra kilometres beyond booked destination charged as per vehicle rate',
          'Waiting charges beyond permitted grace period (₹150/hr after first 30 mins)',
          'Off-corridor detours and additional unscheduled stops',
        ],
        terms: [
          'One-way fare covers point-to-point corridor travel with applicable highway tolls & state permits.',
          '30% advance locks in confirmed dispatch; 70% balance is payable to the assigned driver at trip completion.',
          'All disputes are subject to Ghaziabad / Delhi NCR jurisdiction.',
        ],
      };
  }
}

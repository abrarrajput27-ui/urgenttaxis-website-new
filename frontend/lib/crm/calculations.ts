/**
 * Urgent Taxis Admin CRM — Shared Calculations, Normalization & Master Constants
 * Single source of truth used across Bookings, Insurance CRM, Staff & HR, and Reports.
 */

export const TRIP_TYPES = [
  'One-Way Outstation',
  'Round-Trip Outstation',
  'Local Rental 4/40',
  'Local Rental 6/60',
  'Local Rental 8/80',
  'Local Rental 10/100',
  'Local Rental 12/120',
  'Airport Transfer',
  'Railway Transfer',
] as const;

export const VEHICLE_CATEGORIES = [
  'Hatchback',
  'Sedan',
  'SUV',
  'Ertiga',
  'Tempo Traveller',
  'Luxury',
  'Other',
] as const;

export const FUEL_TYPES = ['Petrol', 'Diesel', 'CNG', 'Petrol+CNG'] as const;

export const PLATFORMS = [
  'MYF',
  'Savaari',
  'Gozo',
  'Taxi Sanchalak',
  'Group',
  'Direct',
  'Justdial',
  'Google',
  'Other',
] as const;

export const COLLECTION_MODES = [
  'Cash',
  'Online',
  'Paytm',
  'PhonePe',
  'Google Pay',
  'Bank Transfer',
  'Platform Account',
  'Other',
] as const;

export const SAVAARI_PANELS = [
  { name: 'Mohd Abrar', phone: '8595066033', label: 'Mohd Abrar - 8595066033' },
  { name: 'Imran', phone: '9311660799', label: 'Imran - 9311660799' },
  { name: 'Mohd Shavej', phone: '9870998802', label: 'Mohd Shavej - 9870998802' },
] as const;

export const STATE_TAX_TYPES = ['Daily', 'Monthly', '3 Month', 'Other'] as const;

export const DRIVER_PAYMENT_STATUSES = ['Paid', 'Hold', 'Partial', 'Pending'] as const;

export const INSURANCE_VEHICLE_TYPES = [
  'Two Wheeler',
  'Three Wheeler',
  'Four Wheeler',
  'Goods Vehicle',
  'Commercial Vehicle',
  'Other',
] as const;

export const INSURANCE_RESPONSES = [
  'Interested',
  'Not Interested',
  'Call Later',
  'Switched Off',
  'Not Reachable',
  'Already Done',
  'Done By Other',
] as const;

export const INSURANCE_STATUSES = [
  'Expiring Soon',
  'Interested',
  'Quote Sent',
  'Payment Pending',
  'Policy Done',
  'Done By Other',
  'Not Interested',
] as const;

export const INSURANCE_PLATFORMS = [
  'Noori Insurance',
  'Square Insurance',
  'Insurance Dekho',
  'Other',
] as const;

export const INSURANCE_QUOTE_STATUSES = [
  'Quote Sent',
  'Payment Pending',
  'Policy Done',
  'Rejected',
] as const;

export const PARTNER_LOGO_PRESETS = [
  'MakeMyTrip',
  'Savaari',
  'Goibibo',
  'Redbus',
  'EaseMyTrip',
  'Justdial',
  'Google',
  'Tripadvisor',
] as const;

export const VEHICLE_SEATING_BY_MODEL: Record<string, number> = {
  alto: 4,
  wagonr: 4,
  swift: 4,
  i10: 4,
  i20: 4,
  dzire: 4,
  aura: 4,
  amaze: 4,
  etios: 4,
  xcent: 4,
  ciaz: 4,
  ertiga: 6,
  xl6: 6,
  rumion: 6,
  carens: 6,
  innova: 7,
  'innova crysta': 7,
  'innova hycross': 7,
  scorpio: 7,
  bolero: 7,
  fortuner: 7,
  'tempo traveller': 12,
  traveller: 12,
  urbania: 17,
};

export const INSURANCE_BRAND_MODEL_MAP: Record<string, Record<string, string[]>> = {
  'Two Wheeler': {
    Hero: ['Splendor Plus', 'HF Deluxe', 'Passion Pro', 'Glamour', 'Pleasure Plus', 'Destini 125'],
    Honda: ['Activa 6G', 'Shine', 'SP 125', 'Unicorn', 'Dio', 'Hornet 2.0'],
    TVS: ['Jupiter', 'Apache RTR 160', 'Ntorq 125', 'Raider 125', 'XL100', 'Sport'],
    Bajaj: ['Pulsar 150', 'Pulsar 125', 'Platina', 'CT 100', 'Avenger', 'Chetak'],
    'Royal Enfield': ['Classic 350', 'Bullet 350', 'Hunter 350', 'Meteor 350'],
    Suzuki: ['Access 125', 'Burgman Street', 'Gixxer'],
    Yamaha: ['FZ-S', 'R15', 'MT-15', 'RayZR'],
  },
  'Three Wheeler': {
    Bajaj: ['RE Compact', 'Maxima Z', 'Maxima C'],
    Piaggio: ['Ape City', 'Ape Xtra'],
    Mahindra: ['Alfa', 'Treo'],
    TVS: ['King Deluxe', 'King Duramax'],
  },
  'Four Wheeler': {
    'Maruti Suzuki': ['Swift', 'Dzire', 'WagonR', 'Ertiga', 'Baleno', 'Brezza', 'Alto K10', 'XL6', 'Fronx', 'Grand Vitara'],
    Hyundai: ['Aura', 'i20', 'Grand i10 Nios', 'Creta', 'Venue', 'Verna', 'Exter'],
    Tata: ['Nexon', 'Punch', 'Altroz', 'Tiago', 'Tigor', 'Harrier', 'Safari'],
    Mahindra: ['Scorpio-N', 'Scorpio Classic', 'XUV700', 'XUV300', 'Bolero', 'Thar'],
    Toyota: ['Innova Crysta', 'Innova Hycross', 'Fortuner', 'Glanza', 'Urban Cruiser Hyryder', 'Rumion', 'Etios'],
    Honda: ['Amaze', 'City', 'Elevate'],
    Kia: ['Seltos', 'Sonet', 'Carens'],
  },
  'Goods Vehicle': {
    Tata: ['Ace Gold', 'Intra V30', 'Intra V50', '407', 'LPT 1109'],
    Mahindra: ['Bolero Pik-Up', 'Jeeto', 'Supro Profit Truck'],
    'Ashok Leyland': ['Dost', 'Bada Dost', 'Partner'],
    Eicher: ['Pro 2049', 'Pro 3015'],
  },
  'Commercial Vehicle': {
    'Maruti Suzuki': ['Dzire Tour S', 'Ertiga Tour M', 'Eeco Tour V', 'WagonR Tour H3'],
    Hyundai: ['Aura Prime SD', 'Xcent Prime'],
    Toyota: ['Innova Crysta Commercial', 'Etios Commercial', 'Rumion'],
    Force: ['Traveller 12 Seater', 'Traveller 17 Seater', 'Urbania'],
  },
  Other: {
    Other: ['Other'],
  },
};

export function normalizePhone(raw: string | null | undefined): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) return digits.slice(-10);
  if (digits.length > 10) return digits.slice(-10);
  return digits;
}

export function formatVehicleNumber(raw: string | null | undefined): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function normalizeKey(raw: string | null | undefined): string {
  return String(raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function inferSeatingCapacity(model: string | null | undefined, category?: string | null): number {
  const m = normalizeKey(model);
  if (m) {
    for (const [key, seats] of Object.entries(VEHICLE_SEATING_BY_MODEL)) {
      if (m.includes(key)) return seats;
    }
  }
  const c = normalizeKey(category);
  if (c.includes('tempo')) return 12;
  if (c.includes('ertiga')) return 6;
  if (c.includes('suv')) return 7;
  if (c.includes('hatchback') || c.includes('sedan') || c.includes('luxury')) return 4;
  return 4;
}

/** MYF auto deduction: My Amount = Total Booking Amount - 20% */
export function calcMyfMyAmount(totalBookingAmount: number): number {
  const total = Math.max(0, Number(totalBookingAmount) || 0);
  return Math.round(total * 0.8 * 100) / 100;
}

/**
 * Expected MYF payment date:
 * Next applicable Saturday strictly after trip date (if trip is Fri or Sat, rolls to the following Saturday).
 */
export function calcMyfExpectedSaturday(tripDateStr: string | null | undefined): string | null {
  if (!tripDateStr) return null;
  const parts = tripDateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  if (Number.isNaN(d.getTime())) return null;
  const dow = d.getUTCDay(); // 0=Sun .. 5=Fri, 6=Sat
  let daysToAdd = (6 - dow + 7) % 7;
  if (daysToAdd <= 1) {
    // Exclude immediate Saturday (if Fri -> +8 days, Sat -> +7 days)
    daysToAdd += 7;
  }
  d.setUTCDate(d.getUTCDate() + daysToAdd);
  return d.toISOString().slice(0, 10);
}

export interface CngEntry {
  amount: number;
  location?: string;
  datetime?: string;
}

export interface TollEntry {
  toll_name: string;
  amount: number;
  route?: string;
  datetime?: string;
}

export interface StateTaxEntry {
  tax_type: string;
  state_name: string;
  amount: number;
  datetime?: string;
}

export function calcOurVehicleProfit(params: {
  myAmount: number;
  cngEntries: CngEntry[];
  tollEntries: TollEntry[];
  stateTaxEntries: StateTaxEntry[];
  petrolFilledAmount: number;
  otherCharges: number;
}) {
  const cngTotal = params.cngEntries.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const tollTotal = params.tollEntries.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const stateTaxTotal = params.stateTaxEntries.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const petrol = Number(params.petrolFilledAmount) || 0;
  const other = Number(params.otherCharges) || 0;
  const totalExpense = round2(cngTotal + tollTotal + stateTaxTotal + petrol + other);
  const netProfit = round2((Number(params.myAmount) || 0) - totalExpense);
  return {
    cngTotal: round2(cngTotal),
    tollTotal: round2(tollTotal),
    stateTaxTotal: round2(stateTaxTotal),
    totalExpense,
    netProfit,
  };
}

export function calcOutsiderProfit(myAmount: number, driverAmount: number) {
  const profit = round2((Number(myAmount) || 0) - (Number(driverAmount) || 0));
  return { profit };
}

export function calcGroupSettlement(acceptedAmount: number, cashCollection: number) {
  const diff = round2((Number(cashCollection) || 0) - (Number(acceptedAmount) || 0));
  if (diff > 0) return { payableToVendor: diff, receivableFromVendor: 0 };
  if (diff < 0) return { payableToVendor: 0, receivableFromVendor: Math.abs(diff) };
  return { payableToVendor: 0, receivableFromVendor: 0 };
}

export function calcSalaryFinalPayable(params: {
  basicSalary: number;
  incentive: number;
  penalty: number;
  advance: number;
  leaveDeduction: number;
}) {
  return round2(
    (Number(params.basicSalary) || 0) +
      (Number(params.incentive) || 0) -
      (Number(params.penalty) || 0) -
      (Number(params.advance) || 0) -
      (Number(params.leaveDeduction) || 0)
  );
}

export function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function getTimeGreeting(date = new Date()): string {
  const h = Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      hour12: false,
    }).format(date)
  ) % 24;
  if (h < 12) return 'Good Morning';
  if (h < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export function formatRoleDesignation(role: string | undefined): string {
  const r = String(role || 'admin').toLowerCase();
  if (r.includes('super')) return 'Administrator';
  if (r.includes('insurance')) return 'Insurance Executive';
  if (r.includes('booking') || r.includes('operation')) return 'Booking Operations';
  if (r.includes('finance') || r.includes('account')) return 'Accounts & Finance';
  if (r.includes('admin')) return 'Administrator';
  return role || 'Staff';
}

export function computeExpiryAlertStatus(expiryDateStr: string | null | undefined): {
  label: string;
  daysLeft: number | null;
  urgent: boolean;
} {
  if (!expiryDateStr) return { label: 'No Expiry Set', daysLeft: null, urgent: false };
  const s = String(expiryDateStr).trim();
  if (!s) return { label: 'No Expiry Set', daysLeft: null, urgent: false };

  let expTs: number | null = null;
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) {
    expTs = Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  } else {
    const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (dmy) {
      expTs = Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
    } else {
      const parsed = Date.parse(s);
      if (!Number.isNaN(parsed)) {
        const d = new Date(parsed);
        expTs = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
      }
    }
  }
  if (expTs === null) return { label: 'Invalid Date', daysLeft: null, urgent: false };

  const now = new Date();
  const todayTs = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const daysLeft = Math.round((expTs - todayTs) / (1000 * 60 * 60 * 24));
  if (daysLeft < 0) return { label: `Expired (${Math.abs(daysLeft)}d ago)`, daysLeft, urgent: true };
  if (daysLeft === 0) return { label: 'Expiring TODAY', daysLeft, urgent: true };
  if (daysLeft <= 15) return { label: `Expiring in ${daysLeft}d`, daysLeft, urgent: true };
  if (daysLeft <= 45) return { label: `Due Soon (${daysLeft}d)`, daysLeft, urgent: false };
  return { label: `Valid (${daysLeft}d left)`, daysLeft, urgent: false };
}

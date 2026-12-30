'use client';

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ImportReportCard, { type ImportReportSummary } from '@/components/admin/ImportReportCard';
import ModernDatePicker from '@/components/admin/ModernDatePicker';
import { adminPrompt } from '@/components/admin/AdminPromptHost';
import {
  AlertTriangle,
  BadgePercent,
  Bell,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UploadCloud,
  UserCheck,
  X,
} from 'lucide-react';
import {
  INSURANCE_BRAND_MODEL_MAP,
  INSURANCE_PLATFORMS,
  INSURANCE_QUOTE_STATUSES,
  INSURANCE_RESPONSES,
  INSURANCE_STATUSES,
  INSURANCE_VEHICLE_TYPES,
  computeExpiryAlertStatus,
  formatVehicleNumber,
} from '@/lib/crm/calculations';
import { showCrmToast } from '@/components/admin/CrmToast';
import DocumentUploadBox from '@/components/admin/DocumentUploadBox';
import AdminFileDropzone from '@/components/admin/AdminFileDropzone';

interface InsuranceClientRow {
  id: string;
  customer_name: string;
  mobile_number: string;
  vehicle_number: string;
  vehicle_type: string;
  brand?: string;
  model?: string;
  variant?: string;
  fuel_type?: string;
  registration_date?: string;
  previous_expiry_date?: string;
  last_policy_company?: string;
  last_claim_status?: string;
  rc_collected?: boolean;
  last_policy_collected?: boolean;
  documents_collected?: boolean;
  reference_name?: string;
  reference_number?: string;
  assigned_staff_name?: string;
  status: string;
  remarks?: string;
  next_followup_date?: string;
  reminder_active?: boolean;
  policy_done_data?: Record<string, unknown>;
}

interface FollowupRow {
  id: string;
  client_id: string;
  followup_number: number;
  followup_date: string;
  staff_name?: string;
  response: string;
  remarks?: string;
  next_followup_date?: string;
  reminder_active?: boolean;
}

interface QuoteRow {
  id: string;
  client_id: string;
  platform_name: string;
  insurer_company: string;
  net_amount: number;
  total_premium: number;
  duration_months: number;
  ncb_pct: number;
  idv_value: number;
  last_idv_value: number;
  customer_discount: number;
  our_margin: number;
  document_url?: string;
  status: string;
  notes?: string;
  created_at?: string;
  updated_at?: string;
}

interface QuoteAddonItem {
  name: string;
  amount: number;
  condition: string;
}

interface QuoteMeta {
  handled_by: string;
  policy_type: string;
  provider_name: string;
  provider_phone: string;
  od_amount: number;
  tp_amount: number;
  addon_amount: number;
  addons: string;
  addon_items?: QuoteAddonItem[];
  gst_amount: number;
  payout_basis?: 'NET' | 'OD' | 'TP' | 'TOTAL' | 'SPLIT' | 'FLAT';
  payout_pct: number;
  tp_payout_pct?: number;
  expected_payout: number;
  payout_account?: string;
  payout_expected_date?: string;
  payout_received?: number;
  payout_received_date?: string;
  payout_utr?: string;
  payout_status: string;
  payout_condition: string;
  valid_until: string;
  user_notes: string;
}

const PAYOUT_BASIS_OPTIONS: Array<{ value: 'NET' | 'OD' | 'TP' | 'TOTAL' | 'SPLIT' | 'FLAT'; label: string }> = [
  { value: 'NET', label: 'On Net Premium (%)' },
  { value: 'OD', label: 'On OD Only (%)' },
  { value: 'TP', label: 'On TP Only (%)' },
  { value: 'TOTAL', label: 'On Total Premium (%)' },
  { value: 'SPLIT', label: 'Split (OD % + TP %)' },
  { value: 'FLAT', label: 'Fixed Amount (₹)' },
];

const QUOTE_ADDON_CATALOG: Array<{ name: string; defaultAmount: number; condition: string }> = [
  { name: 'Zero Dep (Nil Depreciation)', defaultAmount: 2500, condition: 'Up to 5 yrs age, max 2 claims/yr' },
  { name: 'RSA (Road Side Assistance)', defaultAmount: 499, condition: '24x7 towing, flat tyre, battery jumpstart' },
  { name: 'Engine Protect', defaultAmount: 1800, condition: 'Water ingress & hydrostatic lock covered' },
  { name: 'IMT-23', defaultAmount: 1500, condition: 'Commercial — lamps, tyres, bumpers, paint' },
  { name: 'Consumables Cover', defaultAmount: 900, condition: 'Engine oil, nuts, bolts, coolant, brake fluid' },
  { name: 'Return to Invoice (RTI)', defaultAmount: 2200, condition: 'Total loss/theft — ex-showroom + road tax' },
  { name: 'NCB Protect', defaultAmount: 750, condition: 'Protects NCB after 1 own-damage claim' },
  { name: 'Key Protect', defaultAmount: 550, condition: 'Lost/stolen key replacement & lockset' },
  { name: 'Tyre Protect', defaultAmount: 1200, condition: 'Bulge, cut, puncture damage (non-wear)' },
  { name: 'PA Cover (Owner-Driver ₹15L)', defaultAmount: 375, condition: 'Mandatory unless valid separate PA policy' },
  { name: 'Paid Driver Cover (LL)', defaultAmount: 50, condition: 'Legal liability for paid driver' },
  { name: 'Unnamed Passenger Cover', defaultAmount: 250, condition: 'Per-seat personal accident cover' },
  { name: 'CNG / LPG Kit Cover', defaultAmount: 1200, condition: 'Endorsed bi-fuel kit value covered' },
  { name: 'Electrical / Non-Electrical Accessories', defaultAmount: 800, condition: 'Declared aftermarket accessories' },
];

const INDIAN_INSURANCE_COMPANIES = [
  'ICICI Lombard General Insurance',
  'HDFC ERGO General Insurance',
  'Bajaj Allianz General Insurance',
  'Tata AIG General Insurance',
  'Go Digit General Insurance',
  'Acko General Insurance',
  'Reliance General Insurance',
  'The New India Assurance',
  'National Insurance Company',
  'United India Insurance',
  'The Oriental Insurance',
  'SBI General Insurance',
  'Zurich Kotak General Insurance',
  'Future Generali India Insurance',
  'IFFCO Tokio General Insurance',
  'Cholamandalam MS General Insurance',
  'Shriram General Insurance',
  'Magma HDI General Insurance',
  'Royal Sundaram General Insurance',
  'Liberty General Insurance',
  'Universal Sompo General Insurance',
  'Raheja QBE General Insurance',
  'Zuno General Insurance (Edelweiss)',
  'Navi General Insurance',
  'Kshema General Insurance',
  'Generali Central Insurance',
];

const PAYOUT_ACCOUNTS = [
  'ICICI Bank',
  'HDFC Bank',
  'SBI Bank',
  'Axis Bank',
  'Kotak Bank',
  'Cash',
  'Noori Portal Wallet',
  'Square Portal Wallet',
  'Broker Account',
];

function computeInsuranceProfit(input: {
  od: number;
  tp: number;
  addon: number;
  net: number;
  gst: number;
  total: number;
  basis: 'NET' | 'OD' | 'TP' | 'TOTAL' | 'SPLIT' | 'FLAT';
  payoutPct: number;
  tpPayoutPct: number;
  flatPayout: number;
  discount: number;
}) {
  const effectiveNet = input.net > 0 ? input.net : input.od + input.tp + input.addon;
  const effectiveTotal = input.total > 0 ? input.total : effectiveNet + input.gst;
  let commission = input.flatPayout;
  if (input.basis === 'NET') {
    commission = Math.round(((effectiveNet || effectiveTotal) * input.payoutPct) / 100);
  } else if (input.basis === 'OD') {
    commission = Math.round((input.od * input.payoutPct) / 100);
  } else if (input.basis === 'TP') {
    commission = Math.round((input.tp * input.payoutPct) / 100);
  } else if (input.basis === 'TOTAL') {
    commission = Math.round((effectiveTotal * input.payoutPct) / 100);
  } else if (input.basis === 'SPLIT') {
    commission = Math.round((input.od * input.payoutPct) / 100 + (input.tp * input.tpPayoutPct) / 100);
  }
  const customerFinal = Math.max(0, effectiveTotal - input.discount);
  const policyLandingCost = Math.max(0, effectiveTotal - commission);
  const netProfit = commission - input.discount;
  return { effectiveNet, effectiveTotal, commission, customerFinal, policyLandingCost, netProfit };
}

const QUOTE_POLICY_TYPES = [
  'Comprehensive (OD + TP)',
  'Comprehensive with Add-ons',
  'Third Party (TP)',
  'Standalone OD (Own Damage Only)',
  'Bundled (1 Yr OD + 3/5 Yr TP)',
];

const DEFAULT_BROKER_DIRECTORY: Array<{ brokerName: string; managerName: string; managerPhone: string; managerWhatsapp: string }> = [
  { brokerName: 'Noori Insurance', managerName: 'Noori', managerPhone: '9717553744', managerWhatsapp: '9717553744' },
  { brokerName: 'Square Insurance', managerName: 'Kavita Meena', managerPhone: '9783301389', managerWhatsapp: '9783301389' },
  { brokerName: 'Insurance Dekho', managerName: '', managerPhone: '', managerWhatsapp: '' },
  { brokerName: 'Other', managerName: '', managerPhone: '', managerWhatsapp: '' },
];

const BREAK_IN_TRANSFER_OPTIONS = [
  'No Break-in / No Transfer (Running Policy)',
  'Policy Expired (≤ 90 Days — Inspection Break-in)',
  'Policy Expired (> 90 Days — NCB Lost + Break-in)',
  'Ownership Transfer (Name Change / Endorsement)',
  'Transfer + Break-in (Both Required)',
  'Fresh / New Registration (Brand New Vehicle)',
];

const BROKER_DIR_STORAGE_KEY = 'urgent_taxis_broker_directory_v1';

const DEFAULT_REQ_BANKS = [
  'ICICI Lombard General Insurance',
  'HDFC ERGO General Insurance',
  'Bajaj Allianz General Insurance',
  'Tata AIG General Insurance',
  'Go Digit General Insurance',
];

function cleanInsurerNameOnly(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  // Skip entries that are purely digits / policy numbers / phone numbers
  if (!/[a-zA-Z]{3,}/.test(s)) return '';
  // Strip trailing/leading numeric IDs, codes, phone-like sequences (6+ digits)
  return s
    .replace(/\b\d{6,}\b/g, '')
    .replace(/\s*\([^)]*\d{4,}[^)]*\)/g, '')
    .replace(/\s*[-–|/:]+\s*$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const PAYOUT_STATUSES = ['Pending', 'Approved', 'Received', 'Conditional / Hold'];

function parseQuoteMeta(notes?: string | null, fallbackHandler = ''): QuoteMeta {
  const empty: QuoteMeta = {
    handled_by: fallbackHandler,
    policy_type: 'Comprehensive',
    provider_name: '',
    provider_phone: '',
    od_amount: 0,
    tp_amount: 0,
    addon_amount: 0,
    addons: '',
    gst_amount: 0,
    payout_pct: 0,
    expected_payout: 0,
    payout_status: 'Pending',
    payout_condition: '',
    valid_until: '',
    user_notes: '',
  };
  if (!notes) return empty;
  const trimmed = notes.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as Partial<QuoteMeta> & { _v?: number };
      return {
        handled_by: String(parsed.handled_by ?? fallbackHandler),
        policy_type: String(parsed.policy_type || 'Comprehensive'),
        provider_name: String(parsed.provider_name || ''),
        provider_phone: String(parsed.provider_phone || ''),
        od_amount: Number(parsed.od_amount) || 0,
        tp_amount: Number(parsed.tp_amount) || 0,
        addon_amount: Number(parsed.addon_amount) || 0,
        addons: String(parsed.addons || ''),
        addon_items: Array.isArray(parsed.addon_items) ? parsed.addon_items : undefined,
        gst_amount: Number(parsed.gst_amount) || 0,
        payout_basis: (parsed.payout_basis as QuoteMeta['payout_basis']) || 'NET',
        payout_pct: Number(parsed.payout_pct) || 0,
        tp_payout_pct: Number(parsed.tp_payout_pct) || 0,
        expected_payout: Number(parsed.expected_payout) || 0,
        payout_account: String(parsed.payout_account || ''),
        payout_expected_date: String(parsed.payout_expected_date || ''),
        payout_received: Number(parsed.payout_received) || 0,
        payout_received_date: String(parsed.payout_received_date || ''),
        payout_utr: String(parsed.payout_utr || ''),
        payout_status: String(parsed.payout_status || 'Pending'),
        payout_condition: String(parsed.payout_condition || ''),
        valid_until: String(parsed.valid_until || ''),
        user_notes: String(parsed.user_notes || ''),
      };
    } catch {
      return { ...empty, user_notes: trimmed };
    }
  }
  return { ...empty, user_notes: trimmed };
}

function serializeQuoteMeta(meta: QuoteMeta): string {
  return JSON.stringify({ _v: 2, ...meta });
}

function formatINR(val: number): string {
  return `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;
}

function formatAadhaar(v: string): string {
  const d = String(v || '').replace(/\D/g, '').slice(0, 12);
  return d.replace(/(\d{4})(?=\d)/g, '$1 ').trim();
}

function formatPan(v: string): string {
  return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
}

function formatGst(v: string): string {
  return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15);
}

function formatIndianPhone(v: string): string {
  const s = String(v || '').trim();
  const d = s.replace(/\D/g, '');
  if (s.startsWith('+') && d.length >= 10) return `+${d}`;
  if (d.length > 10 && !d.startsWith('91')) return `+${d}`;
  return d.length > 10 ? d.slice(-10) : d;
}

const KEEP_UPPER_WORDS = new Set([
  'PVT', 'LTD', 'LLP', 'INC', 'CO', 'EV', 'CNG', 'LPG', 'AC', 'RC', 'PAN', 'GST',
  'ICICI', 'HDFC', 'SBI', 'AIG', 'MS', 'HDI', 'QBE', 'TPA', 'GCV', 'PCV', 'LCV', 'SCV', 'HCV', 'BMW', 'TVS', 'JCB',
]);

function formatTitleCase(v: string): string {
  return String(v || '')
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((word) => {
      if (!word) return '';
      const bare = word.toUpperCase().replace(/[^A-Z]/g, '');
      if (KEEP_UPPER_WORDS.has(bare)) return word.toUpperCase();
      return word.toLowerCase().replace(/^([a-z])/, (m) => m.toUpperCase());
    })
    .join(' ');
}

function buildWaPhone(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  return digits;
}

function getRenewalStage(daysLeft: number): { key: string; label: string; badgeCls: string } | null {
  if (daysLeft < -30) return null; // Too old lapsed
  if (daysLeft < 0) return { key: 'EXPIRED', label: `Expired ${Math.abs(daysLeft)}d ago`, badgeCls: 'bg-rose-50 text-rose-700 border-rose-200' };
  if (daysLeft === 0) return { key: 'URGENT', label: 'Expiring TODAY', badgeCls: 'bg-rose-100 text-rose-800 border-rose-300' };
  if (daysLeft <= 3) return { key: 'URGENT', label: `${daysLeft}d left (Critical)`, badgeCls: 'bg-rose-50 text-rose-700 border-rose-200' };
  if (daysLeft <= 7) return { key: '7D', label: `${daysLeft}d left (7d Alert)`, badgeCls: 'bg-amber-50 text-amber-800 border-amber-200' };
  if (daysLeft <= 15) return { key: '15D', label: `${daysLeft}d left (15d Alert)`, badgeCls: 'bg-amber-50/70 text-amber-700 border-amber-200/80' };
  if (daysLeft <= 30) return { key: '30D', label: `${daysLeft}d left (1 Month)`, badgeCls: 'bg-sky-50 text-sky-700 border-sky-200' };
  if (daysLeft <= 60) return { key: '60D', label: `${daysLeft}d left (2 Months)`, badgeCls: 'bg-indigo-50 text-indigo-700 border-indigo-200' };
  return null;
}

function getLocalTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getLocalTodayTs(): number {
  const now = new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}

function formatWaDate(raw?: string | null): string {
  if (!raw) return '—';
  const s = String(raw).trim();
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (iso) {
    const m = months[Number(iso[2]) - 1];
    return m ? `${String(Number(iso[3])).padStart(2, '0')} ${m} ${iso[1]}` : s;
  }
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy) {
    const m = months[Number(dmy[2]) - 1];
    return m ? `${String(Number(dmy[1])).padStart(2, '0')} ${m} ${dmy[3]}` : s;
  }
  return s;
}

function isMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua)) return true;
  if (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) return true;
  return false;
}

function buildWaHref(phone: string, text: string): string {
  const num = buildWaPhone(phone);
  return `https://api.whatsapp.com/send?phone=${num}&text=${encodeURIComponent(text)}`;
}

function openWaHref(phone: string, text: string): void {
  const num = buildWaPhone(phone);
  const encoded = encodeURIComponent(text);
  if (isMobileBrowser()) {
    window.location.href = `whatsapp://send?phone=${num}&text=${encoded}`;
    return;
  }
  window.open(`https://api.whatsapp.com/send?phone=${num}&text=${encoded}`, '_blank', 'noopener,noreferrer');
}

function buildRenewalWaMessage(c: InsuranceClientRow, daysLeft: number): string {
  const name = formatTitleCase(c.customer_name || 'Sir/Ma’am');
  const veh = String(c.vehicle_number || '').trim().toUpperCase();
  const expDate = formatWaDate(c.previous_expiry_date);
  const rawModel = String(c.model || '').replace(/\s+CODE-[A-Z0-9-]+/i, '').trim();
  const cleanModel = rawModel ? formatTitleCase(rawModel).split(/\s+/).slice(0, 4).join(' ') : '';
  const vehicleLabel = cleanModel ? `*${veh}* (${cleanModel})` : `*${veh}*`;
  const lastInsurer = c.last_policy_company ? ` (${formatTitleCase(c.last_policy_company)})` : '';

  const stageHeader =
    daysLeft < 0
      ? `🔴 *POLICY EXPIRED — URGENT ADVISORY*`
      : daysLeft === 0
        ? `🚨 *EXPIRING TODAY — PRIORITY ALERT*`
        : daysLeft <= 3
          ? `⏳ *ONLY ${daysLeft} DAYS LEFT — RENEWAL ALERT*`
          : `🛡️ *MOTOR INSURANCE RENEWAL REMINDER*`;

  const statusBlock =
    daysLeft < 0
      ? `🚘 *Vehicle:* ${vehicleLabel}${lastInsurer}\n📅 *Expired On:* *${expDate}* _(${Math.abs(daysLeft)} din pehle)_`
      : daysLeft === 0
        ? `🚘 *Vehicle:* ${vehicleLabel}${lastInsurer}\n📅 *Expiry Date:* *AAJ — ${expDate}*`
        : `🚘 *Vehicle:* ${vehicleLabel}${lastInsurer}\n📅 *Expiry Date:* *${expDate}* _(${daysLeft} din baaki)_`;

  const advisory =
    daysLeft < 0
      ? `⚠️ Policy gap ki wajah se *vehicle inspection*, *NCB loss*, aur challan ka risk badh jata hai.\n💡 Hum aapka *fast break-in renewal* best market rate par bina kisi hassle ke arrange karwa sakte hain.`
      : daysLeft === 0
        ? `⚠️ Aaj renew kar lene se aapka *NCB (No Claim Bonus)* 100% safe rahega aur *inspection delay / policy gap* se aap bach jayenge.\n⚡ Official digital policy sirf *10 minute* mein issued ho jati hai.`
        : daysLeft <= 3
          ? `⚠️ Expiry se pehle renew karwane se aapka *No Claim Bonus (NCB)* safe rehta hai aur policy break ka jhanjhat nahi hota.`
          : `💡 Sahi time par quotes compare karne se aap best coverage *(Zero Dep / OD / TP)* ke saath *maximum renewal saving* pa sakte hain.`;

  const signOff = c.assigned_staff_name
    ? `🤝 Warm regards,\n*${formatTitleCase(c.assigned_staff_name)}*\n🛡️ _Insurance Advisory Desk — *Urgent Taxis*_`
    : `🤝 Warm regards,\n🛡️ *Urgent Taxis — Insurance Advisory Desk*`;

  return [
    stageHeader,
    `Namaste *${name} ji* 🙏`,
    statusBlock,
    advisory,
    [
      `✨ *Hamare Saath Kyun Renew Karein:*`,
      `✅ Top IRDAI-approved insurers ka side-by-side comparison`,
      `💰 Best NCB & maximum eligible discount _(no hidden charges)_`,
      `📄 Instant official policy PDF & online verification`,
      `📞 Claim ke samay dedicated end-to-end support`,
    ].join('\n'),
    [
      `🎉 *SPECIAL RENEWAL OFFER:*`,
      `🔥 Aaj insurance renew karane par payein *₹500 se ₹2,000 tak ka Instant Discount!*`,
    ].join('\n'),
    [
      `📎 *Best Quotes Ke Liye Bas Ye 3 Cheezein Bhej Dein:*`,
      `1️⃣ *RC Copy* (Photo / PDF)`,
      `2️⃣ *Last Policy Copy* (Photo / PDF)`,
      `3️⃣ *Last Policy Claim Status* _(Claim liya tha ya No Claim / NCB Eligible?)_`,
    ].join('\n'),
    daysLeft < 0
      ? `👉 *2–3 best break-in renewal quotes* ke liye upar ke documents share karein ya *"QUOTE"* reply karein. 📩`
      : `👉 *Top 2–3 best renewal quotes + Offer Discount* turant pane ke liye documents bhej dein ya *"QUOTE"* reply karein. 📩`,
    signOff,
  ].join('\n\n');
}

function buildPolicyIssuedWaMessage(params: {
  customerName: string;
  vehicleNumber: string;
  policyCompany: string;
  policyNumber: string;
  expiryDate: string;
  policyUrl?: string;
}): string {
  const name = formatTitleCase(params.customerName || 'Sir/Ma’am');
  const veh = String(params.vehicleNumber || '').trim().toUpperCase();
  const nextExp = params.expiryDate ? formatWaDate(params.expiryDate) : 'Updated';

  const details = [
    `📋 *Official Policy Summary*`,
    `🚘 *Vehicle No.:* *${veh}*`,
    `🏢 *Insurer:* *${params.policyCompany || '—'}*`,
    `🔖 *Policy No.:* *${params.policyNumber || '—'}*`,
    `📅 *Valid Upto:* *${nextExp}*`,
  ];
  if (params.policyUrl) {
    details.push(`📄 *Policy PDF:* ${params.policyUrl}`);
  }

  return [
    `✅ *POLICY ISSUED SUCCESSFULLY!* 🎉`,
    `Namaste *${name} ji* 🙏`,
    `Aapki gaadi *${veh}* ka insurance renewal hamare saath complete karne ke liye dil se shukriya! Aapka vishwas hamari sabse badi taqat hai. ⭐`,
    details.join('\n'),
    `🔍 Kripya apni policy PDF ek baar verify kar lein _(name, vehicle no., IDV & nominee)_.\n📞 Kisi bhi correction ya *future claim assistance* ke liye hum hamesha ek message door hain.`,
    `⏰ Next renewal se pehle hum aapko samay par yaad dila denge. Safe & happy driving! 🚗✨`,
    `🤝 Warm regards,\n🛡️ *Urgent Taxis — Insurance Advisory Desk*`,
  ].join('\n\n');
}

function getVehicleThumb(c: {
  brand?: string | null;
  model?: string | null;
  vehicle_type?: string | null;
  vehicle_number?: string | null;
  remarks?: string | null;
}): { src: string | null; alt: string; emoji: string; tag: string } {
  const txt = `${c.brand || ''} ${c.model || ''} ${c.remarks || ''}`.toUpperCase();
  const cat = classifyVehicleCategory(c);

  if (txt.includes('HYCROSS')) return { src: '/fleet-brand/Innova Hycross.webp', alt: 'Innova Hycross', emoji: '🚙', tag: 'HYCROSS' };
  if (txt.includes('CRYSTA') || txt.includes('INNOVA')) return { src: '/fleet-brand/Innova Crysta.webp', alt: 'Innova Crysta', emoji: '🚙', tag: 'INNOVA' };
  if (txt.includes('ERTIGA')) return { src: '/fleet-brand/Ertiga.webp', alt: 'Maruti Ertiga', emoji: '🚙', tag: 'ERTIGA' };
  if (txt.includes('ETIOS')) return { src: '/fleet-brand/Etios.webp', alt: 'Toyota Etios', emoji: '🚕', tag: 'ETIOS' };
  if (txt.includes('DZIRE') || txt.includes('SWIFT DZIRE') || txt.includes('DEEZIRE') || txt.includes('AURA') || txt.includes('XCENT') || txt.includes('AMAZE')) {
    return { src: '/fleet-brand/dzire.webp', alt: 'Sedan / Dzire', emoji: '🚕', tag: 'SEDAN' };
  }
  if (txt.includes('URBANIA')) return { src: '/fleet-brand/Urbania.webp', alt: 'Force Urbania', emoji: '🚐', tag: 'URBANIA' };
  if (txt.includes('TRAVELLER') || txt.includes('TEMPO')) return { src: '/fleet-brand/Tempo Traveller.webp', alt: 'Tempo Traveller', emoji: '🚐', tag: 'TEMPO' };
  if (txt.includes('VOLVO')) return { src: '/fleet-brand/volvo bus.webp', alt: 'Volvo Bus', emoji: '🚌', tag: 'VOLVO' };
  if (txt.includes('WAGON') || txt.includes('SWIFT') || txt.includes('I10') || txt.includes('I20') || txt.includes('ALTO') || txt.includes('BALENO')) {
    return { src: '/fleet-brand/Hatchback.webp', alt: 'Hatchback', emoji: '🚗', tag: 'HATCH' };
  }

  // Commercial / 3W / Goods models — clean fallback badges until official OEM WebP files are placed in /public/crm-vehicles/
  if (txt.includes('ACE')) return { src: null, alt: 'Tata Ace Gold', emoji: '🚚', tag: 'ACE' };
  if (txt.includes('INTRA')) return { src: null, alt: 'Tata Intra', emoji: '🚚', tag: 'INTRA' };
  if (txt.includes('BOL MAXX') || txt.includes('BOLERO')) return { src: null, alt: 'Mahindra Bolero Maxx', emoji: '🚚', tag: 'BOLERO' };
  if (txt.includes('SUPER CARRY')) return { src: null, alt: 'Maruti Super Carry', emoji: '🚚', tag: 'CARRY' };
  if (txt.includes('709') || txt.includes('1109') || txt.includes('LPT') || txt.includes('BHARATBENZ')) {
    return { src: null, alt: 'LCV / HCV Truck', emoji: '🚛', tag: 'LCV' };
  }
  if (txt.includes('MAXIMA')) return { src: null, alt: 'Bajaj Maxima Cargo', emoji: '🛺', tag: '3W' };
  if (txt.includes('RAGE') || txt.includes('OMEGA')) return { src: null, alt: 'Omega Seiki Rage+', emoji: '🛺', tag: '3W' };
  if (txt.includes('HILOAD') || txt.includes('EULER')) return { src: null, alt: 'Euler HiLoad EV', emoji: '🛺', tag: '3W' };
  if (txt.includes('VIKRAM')) return { src: null, alt: '3W Cargo / Auto', emoji: '🛺', tag: '3W' };

  // Category fallbacks using existing local official WebP assets where available
  if (cat === 'Taxi / Commercial') return { src: '/fleet-brand/dzire.webp', alt: 'Commercial Taxi', emoji: '🚕', tag: 'TAXI' };
  if (cat === 'Private Car') return { src: '/fleet-brand/Hatchback.webp', alt: 'Private Car', emoji: '🚗', tag: 'CAR' };
  if (cat === 'Tempo / Bus') return { src: '/fleet-brand/Tempo Traveller.webp', alt: 'Tempo / Bus', emoji: '🚐', tag: 'BUS' };
  if (cat === 'Auto / E-Rickshaw') return { src: null, alt: '3W Auto / E-Rickshaw', emoji: '🛺', tag: '3W' };
  if (cat === 'Goods / Loading') return { src: null, alt: 'Goods / Loading', emoji: '🚚', tag: 'GCV' };
  if (cat === 'Two Wheeler') return { src: null, alt: 'Two Wheeler', emoji: '🏍️', tag: '2W' };
  return { src: null, alt: 'Vehicle', emoji: '🚙', tag: 'VEH' };
}

function getInitials(name: string): string {
  const parts = String(name || 'U').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

const VEHICLE_CATEGORIES = [
  { key: 'Two Wheeler', short: '2W (Two Wheeler)', emoji: '🏍️' },
  { key: 'Auto / E-Rickshaw', short: '3W (Auto / E-Rickshaw)', emoji: '🛺' },
  { key: 'Private Car', short: '4W Private', emoji: '🚗' },
  { key: 'Taxi / Commercial', short: '4W Commercial (Taxi)', emoji: '🚕' },
  { key: 'Goods / Loading', short: 'GCV (Goods / Loading)', emoji: '🚚' },
  { key: 'Tempo / Bus', short: 'Bus / Tempo Traveller', emoji: '🚐' },
  { key: 'Other', short: 'Misc / Other', emoji: '🚙' },
] as const;

function classifyVehicleCategory(c: {
  vehicle_type?: string | null;
  vehicle_number?: string | null;
  brand?: string | null;
  model?: string | null;
  remarks?: string | null;
}): string {
  const vt = String(c.vehicle_type || '').toLowerCase();
  // Explicit user-assigned labels first
  if (vt === 'taxi / commercial') return 'Taxi / Commercial';
  if (vt === 'private car') return 'Private Car';
  if (vt === 'goods / loading') return 'Goods / Loading';
  if (vt === 'auto / e-rickshaw') return 'Auto / E-Rickshaw';
  if (vt === 'tempo / bus') return 'Tempo / Bus';
  if (vt === 'two wheeler' || vt.includes('bike') || vt.includes('scooter') || vt.includes('2w')) return 'Two Wheeler';

  const blob = `${c.vehicle_type || ''} ${c.vehicle_number || ''} ${c.brand || ''} ${c.model || ''} ${c.remarks || ''}`.toLowerCase();
  if (/(e-rickshaw|rickshaw|auto|3w|three wheel|jsa|j\.?\s*s\.?\s*auto|lohia|erisha|green evolve|altigreen|api motors|tvs king|humsafar|garv|neev)/.test(blob)) {
    return 'Auto / E-Rickshaw';
  }
  if (/(tata ace|ace gold|scv|lcv|gcv|hcv|cargo|tipper|bharatbenz|daimler|truck|goods|load carrier|loading|pickup|bolero maxi|\bace\b|dost|tractor|lpt|407|610 sk|709)/.test(blob)) {
    return 'Goods / Loading';
  }
  if (/(traveller|tempo|bus|winger|urbania|coach|shuttle)/.test(blob)) {
    return 'Tempo / Bus';
  }
  if (/(taxi|cab|pcv|commercial|yellow|dzire tour|tour s|etios|aura|xcent|ertiga|innova|wagon r)/.test(blob)) {
    return 'Taxi / Commercial';
  }
  // Common Indian commercial/taxi registration patterns (e.g. DL-01-RT-xxxx, HR-38-xx, UP-xx-AT/ET/T, RJ-14-T)
  const vehUp = String(c.vehicle_number || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (/^(DL\d{2}(RT|TA|TB|TC|TD|TE|Y|Z)|HR38|HR\d{2}(TA|TB|TC|T)|UP\d{2}(AT|ET|BT|CT|DT|FT|GT|HT|JT|KT|QT|MT|T)|RJ\d{2}T|UK\d{2}T)/.test(vehUp)) {
    return 'Taxi / Commercial';
  }
  if (/^(DL\d{2}L)/.test(vehUp)) {
    return 'Goods / Loading';
  }
  if (/(private|car|hatchback|sedan|suv|four wheeler|4w)/.test(blob)) {
    return 'Private Car';
  }
  return 'Other';
}

const emptyQuoteForm = (staffName: string) => ({
  platform_name: 'Noori Insurance',
  insurer_company: '',
  provider_name: '',
  provider_phone: '',
  handled_by: staffName,
  policy_type: 'Comprehensive',
  od_amount: 0,
  tp_amount: 0,
  addon_amount: 0,
  addons: '',
  addon_items: [] as QuoteAddonItem[],
  net_amount: 0,
  gst_amount: 0,
  total_premium: 0,
  duration_months: 12,
  ncb_pct: 20,
  idv_value: 0,
  last_idv_value: 0,
  customer_discount: 0,
  payout_basis: 'NET' as 'NET' | 'OD' | 'TP' | 'TOTAL' | 'SPLIT' | 'FLAT',
  payout_pct: 0,
  tp_payout_pct: 0,
  expected_payout: 0,
  payout_status: 'Pending',
  payout_condition: '',
  our_margin: 0,
  valid_until: '',
  document_url: '',
  status: 'Quote Sent',
  user_notes: '',
});

const IMPORT_FIELDS = [
  { key: 'customer_name', label: 'Customer Name *' },
  { key: 'last_name', label: 'Last Name (auto-join)' },
  { key: 'mobile_number', label: 'Mobile Number *' },
  { key: 'vehicle_number', label: 'Vehicle Number *' },
  { key: 'vehicle_type', label: 'Vehicle Type' },
  { key: 'brand', label: 'Brand' },
  { key: 'model', label: 'Model' },
  { key: 'variant', label: 'Variant' },
  { key: 'fuel_type', label: 'Fuel Type' },
  { key: 'registration_date', label: 'Registration Date' },
  { key: 'previous_expiry_date', label: 'Previous Expiry Date' },
  { key: 'last_policy_company', label: 'Last Policy Company' },
  { key: 'remarks', label: 'Remarks' },
];

const emptyClient = (staffName: string) => ({
  id: '',
  customer_name: '',
  mobile_number: '',
  vehicle_number: '',
  vehicle_type: 'Four Wheeler',
  brand: 'Maruti Suzuki',
  model: 'Dzire',
  variant: '',
  fuel_type: 'CNG',
  registration_date: '',
  previous_expiry_date: '',
  last_policy_company: '',
  last_claim_status: 'No Claim',
  rc_collected: false,
  last_policy_collected: false,
  documents_collected: false,
  reference_name: '',
  reference_number: '',
  assigned_staff_name: staffName,
  status: 'Expiring Soon',
  remarks: '',
});

export default function InsuranceClient({ staffName }: { staffName: string }) {
  const [clients, setClients] = useState<InsuranceClientRow[]>([]);
  const [followups, setFollowups] = useState<FollowupRow[]>([]);
  const [quotes, setQuotes] = useState<QuoteRow[]>([]);
  const [migrationPending, setMigrationPending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [teamFilter, setTeamFilter] = useState('ALL');
  const [vehicleCategoryFilter, setVehicleCategoryFilter] = useState('ALL');
  const [expiryQueueTab, setExpiryQueueTab] = useState<'UPCOMING' | 'CALLBACK' | 'EXPIRED' | 'MISSING' | 'ALL'>('UPCOMING');
  const [expiryWindowFilter, setExpiryWindowFilter] = useState('ALL');
  const [dailyCallTarget, setDailyCallTarget] = useState<number>(50);
  const [monthlyPolicyTarget, setMonthlyPolicyTarget] = useState<number>(30);
  const [search, setSearch] = useState('');

  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState(() => emptyClient(staffName));
  const [addWithQuote, setAddWithQuote] = useState(false);
  const [leadQuoteForm, setLeadQuoteForm] = useState(() => emptyQuoteForm(staffName));
  const [leadDocs, setLeadDocs] = useState({ rc_url: '', rc_back_url: '', prev_policy_url: '' });
  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState(1);
  const [deskQuickFilter, setDeskQuickFilter] = useState<'ALL' | 'NO_QUOTE' | 'HAS_QUOTE' | 'DOCS_READY' | 'DOCS_PENDING' | 'WA_SENT'>('ALL');

  // Follow-up 1..5 drawer
  const [activeClient, setActiveClient] = useState<InsuranceClientRow | null>(null);
  const [workspaceClient, setWorkspaceClient] = useState<InsuranceClientRow | null>(null);
  const [fuForm, setFuForm] = useState({
    followup_number: 1,
    followup_date: getLocalTodayIso(),
    staff_name: staffName,
    response: 'Interested',
    remarks: '',
    next_followup_date: '',
    reminder_active: true,
  });

  // Multiple quotes modal
  const [quoteClient, setQuoteClient] = useState<InsuranceClientRow | null>(null);
  const [editingQuoteId, setEditingQuoteId] = useState<string | null>(null);
  const [expandedClientId, setExpandedClientId] = useState<string | null>(null);
  const [editingExpiryId, setEditingExpiryId] = useState<string | null>(null);
  const [expiryDrafts, setExpiryDrafts] = useState<Record<string, string>>({});
  const [savingExpiryId, setSavingExpiryId] = useState<string | null>(null);
  const [quoteForm, setQuoteForm] = useState(() => emptyQuoteForm(staffName));
  const [brokerDropdownOpen, setBrokerDropdownOpen] = useState(false);
  const [insurerDropdownOpen, setInsurerDropdownOpen] = useState(false);
  const [addonPickerVal, setAddonPickerVal] = useState('');
  const [brokerDirectory, setBrokerDirectory] = useState<Array<{ brokerName: string; managerName: string; managerPhone: string; managerWhatsapp: string }>>(DEFAULT_BROKER_DIRECTORY);
  const [showBrokerManager, setShowBrokerManager] = useState(false);
  const [brokerDraft, setBrokerDraft] = useState({ brokerName: '', managerName: '', managerPhone: '', managerWhatsapp: '' });
  const [reqForm, setReqForm] = useState({
    claim_status: 'No Claim (NCB Eligible)',
    prev_ncb: '',
    policy_mode: 'Online' as 'Online' | 'Offline',
    target_policy_type: 'Comprehensive (OD + TP)',
    policy_duration: '1 Yr OD + 1 Yr TP',
    target_idv: '',
    break_in_status: 'No Break-in / No Transfer (Running Policy)',
    selected_banks: [] as string[],
    selected_addons: [] as string[],
    selected_brokers: ['Noori Insurance'] as string[],
    broker_name: 'Noori Insurance',
    manager_name: 'Noori',
    manager_phone: '9717553744',
    manager_whatsapp: '9717553744',
    notes: '',
  });

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(BROKER_DIR_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setBrokerDirectory(
            parsed.map((item: { brokerName?: string; managerName?: string; managerPhone?: string; managerWhatsapp?: string }) => ({
              brokerName: String(item.brokerName || ''),
              managerName: String(item.managerName || ''),
              managerPhone: String(item.managerPhone || ''),
              managerWhatsapp: String(item.managerWhatsapp || item.managerPhone || ''),
            }))
          );
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const saveBrokerDirectoryEntry = (entry: { brokerName: string; managerName: string; managerPhone: string; managerWhatsapp: string }) => {
    const bName = entry.brokerName.trim();
    if (!bName) return;
    const callNo = formatIndianPhone(entry.managerPhone);
    const waNo = formatIndianPhone(entry.managerWhatsapp || entry.managerPhone);
    setBrokerDirectory((prev) => {
      const idx = prev.findIndex((x) => x.brokerName.toLowerCase() === bName.toLowerCase());
      const next = idx >= 0
        ? prev.map((x, i) => (i === idx ? { brokerName: bName, managerName: entry.managerName.trim(), managerPhone: callNo, managerWhatsapp: waNo } : x))
        : [...prev, { brokerName: bName, managerName: entry.managerName.trim(), managerPhone: callNo, managerWhatsapp: waNo }];
      try { window.localStorage.setItem(BROKER_DIR_STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  // Policy Done & Payout modal (Full Indian Motor Insurance Commission & Account Settlement)
  const [policyClient, setPolicyClient] = useState<InsuranceClientRow | null>(null);
  const [policyForm, setPolicyForm] = useState({
    policy_company: '',
    policy_number: '',
    policy_start_date: getLocalTodayIso(),
    policy_expiry_date: '',
    od_amount: 0,
    tp_amount: 0,
    addon_amount: 0,
    net_amount: 0,
    gst_amount: 0,
    premium_paid: 0,
    customer_payment: 0,
    discount: 0,
    payout_basis: 'NET' as 'NET' | 'OD' | 'TP' | 'SPLIT' | 'FLAT',
    payout_pct: 0,
    tp_payout_pct: 0,
    payout_expected: 0,
    our_profit: 0,
    payment_status: 'Paid',
    payout_account: 'ICICI Bank',
    payout_expected_date: '',
    payout_received: 0,
    payout_received_date: '',
    payout_utr: '',
    payout_status: 'Pending',
    policy_url: '',
  });
  const [uploadingPolicy, setUploadingPolicy] = useState(false);
  const [uploadingQuoteDoc, setUploadingQuoteDoc] = useState(false);

  // Permanent Customer Documents, KYC & Nominee Vault modal (stored inside policy_done_data)
  const [docsClient, setDocsClient] = useState<InsuranceClientRow | null>(null);
  const [docsForm, setDocsForm] = useState({
    rc_url: '',
    rc_back_url: '',
    prev_policy_url: '',
    aadhaar_front_url: '',
    aadhaar_back_url: '',
    pan_url: '',
    policy_url: '',
    owner_name: '',
    owner_dob: '',
    owner_email: '',
    aadhaar_number: '',
    pan_number: '',
    gst_number: '',
    address: '',
    pincode: '',
    chassis_number: '',
    engine_number: '',
    hypothecation: '',
    prev_policy_number: '',
    nominee_name: '',
    nominee_relation: 'Spouse',
    nominee_age: '',
    nominee_dob: '',
    appointee_name: '',
    appointee_relation: '',
  });
  const [savingDocs, setSavingDocs] = useState(false);

  // CSV/Excel import with field mapping
  const [showImport, setShowImport] = useState(false);
  const [showPoliciesPanel, setShowPoliciesPanel] = useState(false);
  const [showWaPanel, setShowWaPanel] = useState(false);
  const [showDailyReportPanel, setShowDailyReportPanel] = useState(false);
  const [reportDate, setReportDate] = useState(() => getLocalTodayIso());
  const [reportAllDates, setReportAllDates] = useState(false);
  const [reportStaffFilter, setReportStaffFilter] = useState('ALL');
  const [waStageFilter, setWaStageFilter] = useState('ALL');
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRows, setCsvRows] = useState<string[][]>([]);
  const [fieldMap, setFieldMap] = useState<Record<string, string>>({});
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState('');
  const [importReport, setImportReport] = useState<{ filename: string; summary: ImportReportSummary } | null>(null);
  const [importFileList, setImportFileList] = useState<Array<{ name: string; rows: number; sizeKb: string }>>([]);
  const [importFileMeta, setImportFileMeta] = useState<{ name: string; sizeKb: string } | null>(null);
  const [importDragActive, setImportDragActive] = useState(false);
  const [importPreviewSearch, setImportPreviewSearch] = useState('');
  const [importRawMatrix, setImportRawMatrix] = useState<string[][]>([]);
  const [importFirstRowHeader, setImportFirstRowHeader] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      // Phase 1: Instant first 50 rows from server-side pagination (<1s usable view)
      const firstRes = await fetch('/api/admin/crm/insurance?page=1&limit=50');
      const first = await firstRes.json();
      setMigrationPending(Boolean(first.migrationPending));
      setClients(Array.isArray(first.clients) ? first.clients : []);
      setFollowups(Array.isArray(first.followups) ? first.followups : []);
      setQuotes(Array.isArray(first.quotes) ? first.quotes : []);
      setLoading(false);

      // Phase 2: Immediately hydrate full dataset in background with zero artificial delay
      if (!first.migrationPending && Number(first.totalCount || 0) > (first.clients?.length || 0)) {
        void fetch('/api/admin/crm/insurance?all=1')
          .then((r) => r.json())
          .then((full) => {
            if (full && Array.isArray(full.clients) && full.clients.length > 0) {
              setClients(full.clients);
            }
            if (full && Array.isArray(full.followups)) setFollowups(full.followups);
            if (full && Array.isArray(full.quotes)) setQuotes(full.quotes);
          })
          .catch(() => {
            // Keep first 50 visible rows safely on background hydration error
          });
      }
    } catch {
      showCrmToast('Error While Saving', 'error');
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const brandMap = INSURANCE_BRAND_MODEL_MAP[form.vehicle_type] || INSURANCE_BRAND_MODEL_MAP.Other;
  const brands = Object.keys(brandMap);
  const models = brandMap[form.brand] || Object.values(brandMap)[0] || ['Other'];

  const getVariantOptions = (vt: string, brand: string, model: string): string[] => {
    const key = `${vt} ${brand} ${model}`.toLowerCase();
    if (/dzire/.test(key)) return ['Tour S CNG', 'Tour S Petrol', 'LXI Petrol', 'VXI CNG', 'VXI Petrol', 'ZXI CNG', 'ZXI Petrol', 'ZXI+ AMT', 'VDI Diesel'];
    if (/ertiga/.test(key)) return ['Tour M CNG', 'Tour M Petrol', 'LXI Petrol', 'VXI CNG', 'VXI Petrol', 'ZXI CNG', 'ZXI+ AT', 'VDI Diesel'];
    if (/wagon\s*r/.test(key)) return ['Tour H3 CNG', 'Tour H3 Petrol', 'LXI CNG', 'VXI CNG', 'VXI Petrol', 'ZXI+ AMT'];
    if (/aura/.test(key)) return ['S CNG', 'SX CNG', 'E Petrol', 'S Petrol', 'SX Petrol', 'SX+ AMT'];
    if (/xcent/.test(key)) return ['Prime T+ CNG', 'Prime T CNG', 'S CNG', 'SX Petrol', 'SX Diesel'];
    if (/etios/.test(key)) return ['GD Diesel', 'G Diesel', 'VX Diesel', 'G Petrol', 'V Petrol'];
    if (/innova|crysta|hycross/.test(key)) return ['GX 7Str Diesel', 'GX 8Str Diesel', 'VX Diesel', 'ZX Diesel', 'GX Hybrid', 'ZX Hybrid'];
    if (/ace|gold|intra|super carry|dost/.test(key)) return ['CNG', 'CNG Plus', 'Diesel', 'Petrol', 'EV', 'HD'];
    if (/bolero|maxx|maxi|pickup/.test(key)) return ['Plus Diesel', 'CNG', 'City 1.3T Diesel', 'HD 1.7T Diesel'];
    if (/traveller|tempo|urbania|winger|bus/.test(key)) return ['12 Seater Diesel', '17 Seater Diesel', '20 Seater Diesel', '26 Seater Diesel', 'AC CNG', 'School Bus'];
    if (/rickshaw|auto|3w|three wheel|jsa|lohia|ape|maxima|king/.test(key)) return ['CNG BS6', 'Electric Li-Ion', 'Electric Lead-Acid', 'LPG BS6', 'Diesel'];
    if (/two wheel|bike|scooter|activa|splendor|pulsar|apache|bullet|jupiter/.test(key)) return ['Standard', 'Drum', 'Disc', 'ABS', 'Alloy', 'Electric'];
    if (/taxi|commercial|cab/.test(key)) return ['Tour S CNG', 'Tour M CNG', 'Tour H3 CNG', 'S CNG', 'Prime T+ CNG', 'Diesel Commercial'];
    return ['CNG', 'LXI', 'VXI', 'ZXI', 'ZXI+', 'Base Petrol', 'Base Diesel', 'EV'];
  };

  const inferFuelFromText = (txt: string, fallback = 'CNG'): string => {
    const t = txt.toLowerCase();
    if (/petrol\s*\+\s*cng|bi-fuel|bifuel/.test(t)) return 'Petrol + CNG';
    if (/\bcng\b/.test(t)) return 'CNG';
    if (/\b(ev|electric|li-ion|battery|bov)\b/.test(t)) return 'EV';
    if (/\bhybrid\b/.test(t)) return 'Hybrid';
    if (/\bdiesel\b/.test(t)) return 'Diesel';
    if (/\bpetrol\b/.test(t)) return 'Petrol';
    return fallback;
  };

  const variantOptions = getVariantOptions(form.vehicle_type, form.brand, form.model);

  const handleSaveClient = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const isEdit = Boolean(form.id);
      const shouldCreateQuote = !isEdit && addWithQuote && Boolean(leadQuoteForm.insurer_company.trim());
      const res = await fetch('/api/admin/crm/insurance', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          rc_collected: Boolean(leadDocs.rc_url) || form.rc_collected,
          last_policy_collected: Boolean(leadDocs.prev_policy_url) || form.last_policy_collected,
          policy_done_data: (leadDocs.rc_url || leadDocs.rc_back_url || leadDocs.prev_policy_url)
            ? {
                ...(leadDocs.rc_url ? { rc_url: leadDocs.rc_url } : {}),
                ...(leadDocs.rc_back_url ? { rc_back_url: leadDocs.rc_back_url } : {}),
                ...(leadDocs.prev_policy_url ? { prev_policy_url: leadDocs.prev_policy_url } : {}),
              }
            : undefined,
          status: shouldCreateQuote ? (leadQuoteForm.status === 'Policy Done' ? 'Policy Done' : 'Quote Sent') : form.status,
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.success) {
        showCrmToast(d.message || 'Error While Saving', 'error');
        return;
      }

      // If creating a new lead AND first quote was filled, persist the quote using the exact same format
      if (shouldCreateQuote && d.client?.id) {
        const notesPayload = serializeQuoteMeta({
          handled_by: leadQuoteForm.handled_by.trim() || form.assigned_staff_name || staffName,
          policy_type: leadQuoteForm.policy_type,
          provider_name: leadQuoteForm.provider_name.trim(),
          provider_phone: leadQuoteForm.provider_phone.trim(),
          od_amount: Number(leadQuoteForm.od_amount) || 0,
          tp_amount: Number(leadQuoteForm.tp_amount) || 0,
          addon_amount: Number(leadQuoteForm.addon_amount) || 0,
          addons: leadQuoteForm.addons.trim(),
          gst_amount: Number(leadQuoteForm.gst_amount) || 0,
          payout_pct: Number(leadQuoteForm.payout_pct) || 0,
          expected_payout: Number(leadQuoteForm.expected_payout) || 0,
          payout_status: leadQuoteForm.payout_status,
          payout_condition: leadQuoteForm.payout_condition.trim(),
          valid_until: leadQuoteForm.valid_until,
          user_notes: leadQuoteForm.user_notes.trim(),
        });
        const qRes = await fetch('/api/admin/crm/insurance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'add_quote',
            client_id: d.client.id,
            platform_name: leadQuoteForm.platform_name,
            insurer_company: leadQuoteForm.insurer_company,
            net_amount: Number(leadQuoteForm.net_amount) || 0,
            total_premium: Number(leadQuoteForm.total_premium) || 0,
            duration_months: Number(leadQuoteForm.duration_months) || 12,
            ncb_pct: Number(leadQuoteForm.ncb_pct) || 0,
            idv_value: Number(leadQuoteForm.idv_value) || 0,
            last_idv_value: Number(leadQuoteForm.last_idv_value) || 0,
            customer_discount: Number(leadQuoteForm.customer_discount) || 0,
            our_margin: Number(leadQuoteForm.our_margin) || 0,
            document_url: leadQuoteForm.document_url.trim() || null,
            status: leadQuoteForm.status,
            notes: notesPayload,
          }),
        });
        const qd = await qRes.json();
        if (!qRes.ok || !qd.success) {
          showCrmToast('Lead saved, but quote failed: ' + (qd.message || 'error'), 'error');
        } else {
          showCrmToast(d.merged ? 'Lead Merged & First Quote Saved!' : 'New Lead & First Quote Saved!', 'success');
        }
      } else {
        showCrmToast(isEdit || d.merged ? 'Updated Successfully' : 'Saved Successfully', 'success');
      }

      // Optimistically show newly saved/updated lead & quote immediately before background sync
      if (d.client?.id) {
        setClients((prev) => {
          const exists = prev.some((c) => c.id === d.client.id);
          return exists ? prev.map((c) => (c.id === d.client.id ? { ...c, ...d.client } : c)) : [d.client, ...prev];
        });
      }

      setShowAdd(false);
      setAddWithQuote(false);
      setLeadDocs({ rc_url: '', rc_back_url: '', prev_policy_url: '' });
      setLeadQuoteForm(emptyQuoteForm(staffName));
      // Make newly added/updated lead immediately visible in expiry-wise list
      setExpiryQueueTab('ALL');
      setStatusFilter('ALL');
      setVehicleCategoryFilter('ALL');
      setExpiryWindowFilter('ALL');
      setTeamFilter('ALL');
      setCurrentPage(1);
      await loadData();
    } catch {
      showCrmToast('Error While Saving', 'error');
    }
  };

  const handleSaveFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClient) return;
    try {
      const res = await fetch('/api/admin/crm/insurance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save_followup', client_id: activeClient.id, ...fuForm }),
      });
      const d = await res.json();
      if (!res.ok || !d.success) {
        showCrmToast(d.message || 'Error While Saving', 'error');
        return;
      }
      showCrmToast('Saved Successfully', 'success');
      await loadData();
    } catch {
      showCrmToast('Error While Saving', 'error');
    }
  };

  const openQuoteModal = (c: InsuranceClientRow, quoteToEdit?: QuoteRow) => {
    setQuoteClient(c);
    if (quoteToEdit) {
      const m = parseQuoteMeta(quoteToEdit.notes, c.assigned_staff_name || staffName);
      setEditingQuoteId(quoteToEdit.id);
      setQuoteForm({
        platform_name: quoteToEdit.platform_name || 'Noori Insurance',
        insurer_company: quoteToEdit.insurer_company || '',
        provider_name: m.provider_name || '',
        provider_phone: m.provider_phone || '',
        handled_by: m.handled_by || staffName,
        policy_type: m.policy_type || 'Comprehensive',
        od_amount: m.od_amount || 0,
        tp_amount: m.tp_amount || 0,
        addon_amount: m.addon_amount || 0,
        addons: m.addons || '',
        addon_items: m.addon_items || [],
        net_amount: Number(quoteToEdit.net_amount) || 0,
        gst_amount: m.gst_amount || Math.max(0, (Number(quoteToEdit.total_premium) || 0) - (Number(quoteToEdit.net_amount) || 0)),
        total_premium: Number(quoteToEdit.total_premium) || 0,
        duration_months: Number(quoteToEdit.duration_months) || 12,
        ncb_pct: Number(quoteToEdit.ncb_pct) || 0,
        idv_value: Number(quoteToEdit.idv_value) || 0,
        last_idv_value: Number(quoteToEdit.last_idv_value) || 0,
        customer_discount: Number(quoteToEdit.customer_discount) || 0,
        payout_basis: m.payout_basis || 'NET',
        payout_pct: m.payout_pct || 0,
        tp_payout_pct: m.tp_payout_pct || 0,
        expected_payout: m.expected_payout || 0,
        payout_status: m.payout_status || 'Pending',
        payout_condition: m.payout_condition || '',
        our_margin: Number(quoteToEdit.our_margin) || 0,
        valid_until: m.valid_until || '',
        document_url: quoteToEdit.document_url || '',
        status: quoteToEdit.status || 'Quote Sent',
        user_notes: m.user_notes || '',
      });
    } else {
      setEditingQuoteId(null);
      setQuoteForm(emptyQuoteForm(c.assigned_staff_name || staffName));
    }
  };

  const handleSaveQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quoteClient) return;
    try {
      const notesPayload = serializeQuoteMeta({
        handled_by: quoteForm.handled_by.trim() || staffName,
        policy_type: quoteForm.policy_type,
        provider_name: quoteForm.provider_name.trim(),
        provider_phone: quoteForm.provider_phone.trim(),
        od_amount: Number(quoteForm.od_amount) || 0,
        tp_amount: Number(quoteForm.tp_amount) || 0,
        addon_amount: Number(quoteForm.addon_amount) || 0,
        addons: quoteForm.addons.trim(),
        addon_items: quoteForm.addon_items.length > 0 ? quoteForm.addon_items : undefined,
        gst_amount: Number(quoteForm.gst_amount) || 0,
        payout_basis: quoteForm.payout_basis,
        payout_pct: Number(quoteForm.payout_pct) || 0,
        tp_payout_pct: Number(quoteForm.tp_payout_pct) || 0,
        expected_payout: Number(quoteForm.expected_payout) || 0,
        payout_status: quoteForm.payout_status,
        payout_condition: quoteForm.payout_condition.trim(),
        valid_until: quoteForm.valid_until,
        user_notes: quoteForm.user_notes.trim(),
      });
      const res = await fetch('/api/admin/crm/insurance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: editingQuoteId ? 'update_quote' : 'add_quote',
          quote_id: editingQuoteId || undefined,
          client_id: quoteClient.id,
          platform_name: quoteForm.platform_name,
          insurer_company: quoteForm.insurer_company,
          net_amount: Number(quoteForm.net_amount) || 0,
          total_premium: Number(quoteForm.total_premium) || 0,
          duration_months: Number(quoteForm.duration_months) || 12,
          ncb_pct: Number(quoteForm.ncb_pct) || 0,
          idv_value: Number(quoteForm.idv_value) || 0,
          last_idv_value: Number(quoteForm.last_idv_value) || 0,
          customer_discount: Number(quoteForm.customer_discount) || 0,
          our_margin: Number(quoteForm.our_margin) || 0,
          document_url: quoteForm.document_url.trim() || null,
          status: quoteForm.status,
          notes: notesPayload,
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.success) {
        showCrmToast(d.message || 'Error While Saving', 'error');
        return;
      }
      showCrmToast(editingQuoteId ? 'Quote Updated Successfully' : 'Quote Saved Successfully', 'success');
      setEditingQuoteId(null);
      setQuoteForm(emptyQuoteForm(quoteClient.assigned_staff_name || staffName));
      await loadData();
    } catch {
      showCrmToast('Error While Saving', 'error');
    }
  };

  const handleDeleteQuote = async (quoteId: string) => {
    if (!confirm('Delete this quotation?')) return;
    try {
      const res = await fetch('/api/admin/crm/insurance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_quote', quote_id: quoteId }),
      });
      const d = await res.json();
      if (!res.ok || !d.success) {
        showCrmToast(d.message || 'Error While Deleting Quote', 'error');
        return;
      }
      if (editingQuoteId === quoteId) {
        setEditingQuoteId(null);
        setQuoteForm(emptyQuoteForm(quoteClient?.assigned_staff_name || staffName));
      }
      showCrmToast('Quote Deleted Successfully', 'success');
      await loadData();
    } catch {
      showCrmToast('Error While Deleting Quote', 'error');
    }
  };

  const getWaHistoryMap = (c: InsuranceClientRow | null): Record<string, { count: number; lastAt: string; label?: string }> => {
    if (!c) return {};
    const pd = (c.policy_done_data || {}) as Record<string, unknown>;
    const wh = pd.wa_history;
    if (!wh || typeof wh !== 'object') return {};
    return wh as Record<string, { count: number; lastAt: string; label?: string }>;
  };

  const recordWaSent = async (c: InsuranceClientRow, key: string, label: string) => {
    const nowLabel = new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    const pd = { ...((c.policy_done_data || {}) as Record<string, unknown>) };
    const existing = ((pd.wa_history || {}) as Record<string, { count: number; lastAt: string; label?: string }>);
    const prev = existing[key];
    const nextHistory = {
      ...existing,
      [key]: { count: (prev?.count || 0) + 1, lastAt: nowLabel, label },
    };
    const nextPd = { ...pd, wa_history: nextHistory };
    setClients((prevList) => prevList.map((row) => (row.id === c.id ? { ...row, policy_done_data: nextPd } : row)));
    if (quoteClient?.id === c.id) {
      setQuoteClient((cur) => (cur ? { ...cur, policy_done_data: nextPd } : cur));
    }
    try {
      await fetch('/api/admin/crm/insurance', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: c.id, policy_done_data: nextPd }),
      });
    } catch {
      // Non-blocking history sync; optimistic UI already updated
    }
  };

  const openPolicyModal = (c: InsuranceClientRow) => {
    const pd = (c.policy_done_data || {}) as Record<string, unknown>;
    setPolicyForm({
      policy_company: String(pd.policy_company || c.last_policy_company || ''),
      policy_number: String(pd.policy_number || ''),
      policy_start_date: String(pd.policy_start_date || getLocalTodayIso()),
      policy_expiry_date: String(pd.policy_expiry_date || c.previous_expiry_date || ''),
      od_amount: Number(pd.od_amount) || 0,
      tp_amount: Number(pd.tp_amount) || 0,
      addon_amount: Number(pd.addon_amount) || 0,
      net_amount: Number(pd.net_amount) || 0,
      gst_amount: Number(pd.gst_amount) || 0,
      premium_paid: Number(pd.premium_paid) || 0,
      customer_payment: Number(pd.customer_payment) || 0,
      discount: Number(pd.discount) || 0,
      payout_basis: (pd.payout_basis as 'NET' | 'OD' | 'TP' | 'SPLIT' | 'FLAT') || 'NET',
      payout_pct: Number(pd.payout_pct) || 0,
      tp_payout_pct: Number(pd.tp_payout_pct) || 0,
      payout_expected: Number(pd.payout_expected) || 0,
      our_profit: Number(pd.our_profit) || 0,
      payment_status: String(pd.payment_status || 'Paid'),
      payout_account: String(pd.payout_account || 'ICICI Bank'),
      payout_expected_date: String(pd.payout_expected_date || ''),
      payout_received: Number(pd.payout_received) || 0,
      payout_received_date: String(pd.payout_received_date || ''),
      payout_utr: String(pd.payout_utr || ''),
      payout_status: String(pd.payout_status || (Number(pd.payout_received) > 0 && Number(pd.payout_received) >= Number(pd.payout_expected) ? 'Received' : 'Pending')),
      policy_url: String(pd.policy_url || ''),
    });
    setPolicyClient(c);
  };

  const handleUploadPolicyDoc = async (file: File) => {
    setUploadingPolicy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', 'insurance-policies');
      const res = await fetch('/api/admin/upload', { method: 'POST', body: fd });
      const d = await res.json();
      const fileUrl = String(d.url || d.signedUrl || '');
      if (!res.ok || !fileUrl) {
        showCrmToast(d.message || 'Error While Uploading Policy Document', 'error');
        return;
      }
      setPolicyForm((p) => ({ ...p, policy_url: fileUrl }));
      showCrmToast('Policy Document Uploaded', 'success');
    } catch {
      showCrmToast('Error While Uploading Policy Document', 'error');
    } finally {
      setUploadingPolicy(false);
    }
  };

  const handleUploadQuoteDoc = async (file: File, target: 'modal' | 'lead') => {
    if (file.size > 5 * 1024 * 1024) {
      showCrmToast('File size must be 5MB or less (PDF / JPG / PNG / WEBP)', 'error');
      return;
    }
    setUploadingQuoteDoc(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', 'insurance-quotes');
      const res = await fetch('/api/admin/upload', { method: 'POST', body: fd });
      const d = await res.json();
      const fileUrl = String(d.url || d.signedUrl || '');
      if (!res.ok || !fileUrl) {
        showCrmToast(d.message || 'Error uploading quotation file', 'error');
        return;
      }
      if (target === 'lead') {
        setLeadQuoteForm((q) => ({ ...q, document_url: fileUrl }));
      } else {
        setQuoteForm((q) => ({ ...q, document_url: fileUrl }));
      }
      showCrmToast('Quotation file uploaded (PDF/Image)', 'success');
    } catch {
      showCrmToast('Error uploading quotation file', 'error');
    } finally {
      setUploadingQuoteDoc(false);
    }
  };

  const openDocsModal = (c: InsuranceClientRow) => {
    const pd = (c.policy_done_data || {}) as Record<string, unknown>;
    setDocsForm({
      rc_url: String(pd.rc_url || ''),
      rc_back_url: String(pd.rc_back_url || ''),
      prev_policy_url: String(pd.prev_policy_url || ''),
      aadhaar_front_url: String(pd.aadhaar_front_url || ''),
      aadhaar_back_url: String(pd.aadhaar_back_url || ''),
      pan_url: String(pd.pan_url || ''),
      policy_url: String(pd.policy_url || ''),
      owner_name: String(pd.owner_name || c.customer_name || ''),
      owner_dob: String(pd.owner_dob || ''),
      owner_email: String(pd.owner_email || ''),
      aadhaar_number: formatAadhaar(String(pd.aadhaar_number || '')),
      pan_number: formatPan(String(pd.pan_number || '')),
      gst_number: formatGst(String(pd.gst_number || '')),
      address: String(pd.address || ''),
      pincode: String(pd.pincode || '').replace(/\D/g, '').slice(0, 6),
      chassis_number: String(pd.chassis_number || '').toUpperCase().trim(),
      engine_number: String(pd.engine_number || '').toUpperCase().trim(),
      hypothecation: String(pd.hypothecation || ''),
      prev_policy_number: String(pd.prev_policy_number || '').toUpperCase().trim(),
      nominee_name: String(pd.nominee_name || ''),
      nominee_relation: String(pd.nominee_relation || 'Spouse'),
      nominee_age: String(pd.nominee_age || ''),
      nominee_dob: String(pd.nominee_dob || ''),
      appointee_name: String(pd.appointee_name || ''),
      appointee_relation: String(pd.appointee_relation || ''),
    });
    setDocsClient(c);
  };

  const handleSaveDocsKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docsClient) return;
    setSavingDocs(true);
    try {
      const mergedData = {
        ...(docsClient.policy_done_data || {}),
        ...docsForm,
        pan_number: docsForm.pan_number.toUpperCase().trim(),
        gst_number: docsForm.gst_number.toUpperCase().trim(),
        chassis_number: docsForm.chassis_number.toUpperCase().trim(),
        engine_number: docsForm.engine_number.toUpperCase().trim(),
      };
      const hasRc = Boolean(docsForm.rc_url);
      const hasPrev = Boolean(docsForm.prev_policy_url);
      const allCoreDocs = Boolean(
        docsForm.rc_url && docsForm.aadhaar_front_url && docsForm.aadhaar_back_url && docsForm.pan_url
      );
      const res = await fetch('/api/admin/crm/insurance', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: docsClient.id,
          rc_collected: hasRc || docsClient.rc_collected,
          last_policy_collected: hasPrev || docsClient.last_policy_collected,
          documents_collected: allCoreDocs || docsClient.documents_collected,
          policy_done_data: mergedData,
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.success) {
        showCrmToast(d.message || 'Error saving KYC & documents', 'error');
        return;
      }
      setClients((prev) =>
        prev.map((row) =>
          row.id === docsClient.id
            ? {
                ...row,
                rc_collected: hasRc || row.rc_collected,
                last_policy_collected: hasPrev || row.last_policy_collected,
                documents_collected: allCoreDocs || row.documents_collected,
                policy_done_data: mergedData,
              }
            : row
        )
      );
      showCrmToast('KYC, Nominee & Documents Saved Permanently!', 'success');
      setDocsClient(null);
    } catch {
      showCrmToast('Error saving KYC & documents', 'error');
    } finally {
      setSavingDocs(false);
    }
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!policyClient) return;
    try {
      const mergedData = {
        ...(policyClient.policy_done_data || {}),
        ...policyForm,
      };
      const res = await fetch('/api/admin/crm/insurance', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: policyClient.id,
          status: 'Policy Done',
          previous_expiry_date: policyForm.policy_expiry_date || policyClient.previous_expiry_date,
          last_policy_company: policyForm.policy_company || policyClient.last_policy_company,
          policy_done_data: mergedData,
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.success) {
        showCrmToast(d.message || 'Error While Saving', 'error');
        return;
      }
      showCrmToast('Updated Successfully', 'success');
      setPolicyClient(null);
      await loadData();
    } catch {
      showCrmToast('Error While Saving', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this insurance record?')) return;
    try {
      const res = await fetch(`/api/admin/crm/insurance?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const d = await res.json();
      if (!res.ok || !d.success) {
        showCrmToast(d.message || 'Error While Saving', 'error');
        return;
      }
      showCrmToast('Deleted Successfully', 'success');
      await loadData();
    } catch {
      showCrmToast('Error While Saving', 'error');
    }
  };

  const computeSheetMapping = (rawMatrix: string[][], useFirstRowAsHeader: boolean) => {
    const cleanPhoneDigits = (v: string) => {
      const d = String(v || '').replace(/\D/g, '');
      return d.length >= 10 ? d.slice(-10) : '';
    };
    const isVehPlate = (v: string) => {
      const s = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      return /^[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{3,4}$/.test(s);
    };
    const isChassis = (v: string) => {
      const s = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      return /^[A-Z0-9]{14,18}$/.test(s) && /\d/.test(s) && /[A-Z]/.test(s);
    };
    const isDateVal = (v: string) => /^\d{1,4}[/-]\d{1,2}[/-]\d{1,4}$/.test(String(v || '').trim());

    const colCount = Math.max(...rawMatrix.map((r) => r.length), 0);
    const firstRow = rawMatrix[0] || [];
    const headers = useFirstRowAsHeader
      ? Array.from({ length: colCount }, (_, idx) => String(firstRow[idx] || '').trim() || `Column ${idx + 1}`)
      : Array.from({ length: colCount }, (_, idx) => {
          const sample = String(firstRow[idx] || '').trim();
          const shortSample = sample.length > 16 ? `${sample.slice(0, 14)}…` : sample;
          return shortSample ? `Col ${idx + 1} (${shortSample})` : `Col ${idx + 1}`;
        });
    const dataRows = (useFirstRowAsHeader ? rawMatrix.slice(1) : rawMatrix)
      .filter((r) => r.some((c) => String(c || '').trim() !== ''))
      .map((r) => Array.from({ length: colCount }, (_, idx) => String(r[idx] ?? '').trim()));

    const usedHeaders = new Set<string>();
    const map: Record<string, string> = {};

    // 1. Header-name synonym matching (only when first row is a real header)
    if (useFirstRowAsHeader) {
      const rules: Array<{ key: string; patterns: string[]; exclude?: string[] }> = [
        { key: 'vehicle_number', patterns: ['vehicle number', 'vehicle no', 'veh no', 'reg no', 'reg number', 'registration no', 'registration number', 'rc no', 'cab no', 'car no', 'plate'] },
        { key: 'mobile_number', patterns: ['owner mobile', 'mobile number', 'mobile no', 'mobile', 'phone number', 'phone', 'driver number', 'driver no', 'contact no', 'contact', 'whatsapp', 'cell'] },
        { key: 'last_name', patterns: ['last name', 'surname', 'second name'] },
        { key: 'customer_name', patterns: ['owner name', 'customer name', 'client name', 'party name', 'driver name', 'first name', 'insured name', 'holder name', 'full name', 'name'], exclude: ['company', 'insurer', 'bank', 'staff', 'brand', 'model', 'vehicle', 'platform', 'last name', 'surname'] },
        { key: 'vehicle_type', patterns: ['vehicle category', 'vehicle class', 'vehicle type', 'veh type', 'cab type', 'car type', 'category', 'segment', 'body type', 'wheeler', 'class'], exclude: ['number', 'no', 'reg'] },
        { key: 'brand', patterns: ['vehicle maker', 'maker', 'brand', 'make', 'manufacturer', 'oem'], exclude: ['model'] },
        { key: 'model', patterns: ['vehicle model', 'car model', 'model'], exclude: ['brand', 'make', 'maker'] },
        { key: 'variant', patterns: ['variant', 'trim', 'version', 'sub model'] },
        { key: 'fuel_type', patterns: ['fuel type', 'fuel', 'cng', 'diesel', 'petrol'] },
        { key: 'registration_date', patterns: ['registration date', 'reg date', 'sale date', 'purchase date'] },
        { key: 'previous_expiry_date', patterns: ['previous expiry', 'expiry date', 'policy expiry', 'insurance expiry', 'renewal date', 'due date', 'expiry', 'exp date', 'valid upto', 'valid up to'], exclude: ['registration', 'reg date', 'sale date'] },
        { key: 'last_policy_company', patterns: ['last policy company', 'insurance company', 'insurer company', 'policy company', 'insurer', 'company name', 'company', 'provider'] },
        { key: 'remarks', patterns: ['remarks', 'remark', 'notes', 'note', 'comment', 'comments', 'reason', 'feedback', 'chassis'] },
      ];
      for (const rule of rules) {
        let matched = '';
        for (const pat of rule.patterns) {
          const hit = headers.find((h) => {
            if (usedHeaders.has(h)) return false;
            const low = h.toLowerCase().trim();
            if (rule.exclude?.some((ex) => low.includes(ex))) return false;
            return low === pat || low.includes(pat);
          });
          if (hit) {
            matched = hit;
            break;
          }
        }
        if (matched) {
          map[rule.key] = matched;
          usedHeaders.add(matched);
        }
      }
    }

    // 2. Smart VALUE-BASED detection fallback (works for headerless files like Noori / Only Ace!)
    const sampleRows = dataRows.slice(0, 15);
    const colVals = (ci: number) => sampleRows.map((r) => String(r[ci] || '').trim()).filter(Boolean);

    if (!map.vehicle_number) {
      const idx = headers.findIndex((h, ci) => !usedHeaders.has(h) && colVals(ci).filter(isVehPlate).length >= Math.min(2, colVals(ci).length));
      if (idx >= 0) {
        map.vehicle_number = headers[idx];
        usedHeaders.add(headers[idx]);
      }
    }
    if (!map.mobile_number) {
      const idx = headers.findIndex((h, ci) => !usedHeaders.has(h) && colVals(ci).filter((v) => cleanPhoneDigits(v).length === 10).length >= Math.min(2, colVals(ci).length));
      if (idx >= 0) {
        map.mobile_number = headers[idx];
        usedHeaders.add(headers[idx]);
      }
    }
    if (!map.remarks) {
      const idx = headers.findIndex((h, ci) => !usedHeaders.has(h) && colVals(ci).filter(isChassis).length >= Math.min(2, colVals(ci).length));
      if (idx >= 0) {
        map.remarks = headers[idx];
        usedHeaders.add(headers[idx]);
      }
    }
    if (!map.previous_expiry_date && !map.registration_date) {
      const idx = headers.findIndex((h, ci) => !usedHeaders.has(h) && colVals(ci).filter(isDateVal).length >= Math.min(2, colVals(ci).length));
      if (idx >= 0) {
        map.previous_expiry_date = headers[idx];
        usedHeaders.add(headers[idx]);
      }
    }
    if (!map.vehicle_type) {
      const typeRegex = /(cargo|scv|lcv|lgv|mgv|gcv|hgv|pcv|3wt|three wheel|taxi|cab|auto|rickshaw|tipper|truck|private|bus|traveller|two wheeler|bike)/i;
      const idx = headers.findIndex((h, ci) => !usedHeaders.has(h) && colVals(ci).filter((v) => typeRegex.test(v)).length >= Math.min(2, colVals(ci).length));
      if (idx >= 0) {
        map.vehicle_type = headers[idx];
        usedHeaders.add(headers[idx]);
      }
    }
    if (!map.brand) {
      const brandRegex = /(tata|maruti|suzuki|hyundai|mahindra|honda|toyota|kia|bajaj|tvs|ashok|bharatbenz|eicher|piaggio|force|hero|j\.?\s*s\.?\s*auto)/i;
      const idx = headers.findIndex((h, ci) => !usedHeaders.has(h) && colVals(ci).filter((v) => brandRegex.test(v)).length >= Math.min(2, colVals(ci).length));
      if (idx >= 0) {
        map.brand = headers[idx];
        usedHeaders.add(headers[idx]);
      }
    }
    if (!map.model) {
      const modelRegex = /(ace|gold|lpt|dzire|aura|ertiga|innova|wagon|etios|xcent|bolero|maxx|intra|super carry|maxima|zor|dost|king|super|traveller|tipper|\bsk\b)/i;
      const idx = headers.findIndex((h, ci) => !usedHeaders.has(h) && colVals(ci).filter((v) => modelRegex.test(v)).length >= Math.min(2, colVals(ci).length));
      if (idx >= 0) {
        map.model = headers[idx];
        usedHeaders.add(headers[idx]);
      }
    }
    if (!map.customer_name) {
      const vehIdx = map.vehicle_number ? headers.indexOf(map.vehicle_number) : -1;
      const isAlphaName = (v: string) => /^[A-Za-z][A-Za-z\s./()'-]{1,40}$/.test(v) && !/(delhi|noida|gurgaon|gurugram|faridabad|ghaziabad|mumbai|jaipur|cargo|lcv|lgv|mgv|scv|3wt|cng|diesel|petrol|electric|tata|bajaj|mahindra|maruti)/i.test(v);
      const startIdx = vehIdx >= 0 && vehIdx + 1 < headers.length ? vehIdx + 1 : 0;
      const order = [...headers.slice(startIdx), ...headers.slice(0, startIdx)];
      const hitHeader = order.find((h) => {
        if (usedHeaders.has(h)) return false;
        const ci = headers.indexOf(h);
        const vals = colVals(ci);
        return vals.length > 0 && vals.filter(isAlphaName).length >= Math.min(2, vals.length);
      });
      if (hitHeader) {
        map.customer_name = hitHeader;
        usedHeaders.add(hitHeader);
        const ci = headers.indexOf(hitHeader);
        const nextHeader = headers[ci + 1];
        if (!map.last_name && nextHeader && !usedHeaders.has(nextHeader)) {
          const nextVals = colVals(ci + 1);
          if (nextVals.length > 0 && nextVals.filter(isAlphaName).length >= Math.min(2, nextVals.length)) {
            map.last_name = nextHeader;
            usedHeaders.add(nextHeader);
          }
        }
      }
    }

    return { headers, dataRows, map };
  };

  const detectAndBuildImport = (rawMatrix: string[][], useFirstRowAsHeader: boolean) => {
    const res = computeSheetMapping(rawMatrix, useFirstRowAsHeader);
    setCsvHeaders(res.headers);
    setCsvRows(res.dataRows);
    setFieldMap(res.map);
    return { rows: res.dataRows.length, mapped: Object.keys(res.map).length };
  };

  const handleExcelOrCsvFiles = async (files: File[]) => {
    if (!files || files.length === 0) return;
    // Always wipe previous file state immediately so stale data never remains visible
    resetImportModal();
    try {
      const loadedMeta: Array<{ name: string; rows: number; sizeKb: string }> = [];
      let totalSizeBytes = 0;

      // Single file mode: preserve original raw headers for full manual inspection/override
      if (files.length === 1) {
        const file = files[0];
        totalSizeBytes = file.size;
        const lower = file.name.toLowerCase();
        let rawMatrix: string[][] = [];

        if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
          const XLSX = await import('xlsx');
          const buf = await file.arrayBuffer();
          const wb = XLSX.read(buf, { type: 'array' });
          for (const sheetName of wb.SheetNames) {
            const rows = XLSX.utils
              .sheet_to_json<unknown[]>(wb.Sheets[sheetName], { header: 1, defval: '', raw: false })
              .filter((r) => r.some((c) => String(c || '').trim() !== ''))
              .map((r) => r.map((c) => String(c ?? '').trim()));
            if (rows.length > 0) rawMatrix.push(...rows);
          }
        } else {
          const text = await file.text();
          rawMatrix = text
            .split(/\r?\n/)
            .filter((l) => l.trim())
            .map((line) => line.split(',').map((c) => c.trim().replace(/^"|"$/g, '')));
        }
        if (rawMatrix.length < 1) {
          showCrmToast('Selected file contains no data rows', 'error');
          return;
        }
        const firstRow = rawMatrix[0] || [];
        const row1LooksLikeData = firstRow.some((cell) => {
          const v = String(cell || '').trim();
          const digits = v.replace(/\D/g, '');
          const alnum = v.toUpperCase().replace(/[^A-Z0-9]/g, '');
          return (
            digits.length >= 10 ||
            /^[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{3,4}$/.test(alnum) ||
            (/^[A-Z0-9]{15,18}$/.test(alnum) && /\d/.test(alnum) && /[A-Z]/.test(alnum)) ||
            /^\d{1,4}[/-]\d{1,2}[/-]\d{1,4}$/.test(v)
          );
        });
        const useHeader = !row1LooksLikeData;
        setImportRawMatrix(rawMatrix);
        setImportFirstRowHeader(useHeader);
        setImportFileList([{ name: file.name, rows: useHeader ? Math.max(0, rawMatrix.length - 1) : rawMatrix.length, sizeKb: `${Math.max(1, Math.round(file.size / 1024))} KB` }]);
        setImportFileMeta({ name: file.name, sizeKb: `${Math.max(1, Math.round(file.size / 1024))} KB` });
        const info = detectAndBuildImport(rawMatrix, useHeader);
        showCrmToast(`Loaded ${info.rows} rows (${info.mapped} fields auto-mapped${!useHeader ? ' • headerless' : ''})`, 'info');
        return;
      }

      // MULTI-FILE MODE: Normalize EVERY file & sheet INDEPENDENTLY into canonical CRM columns!
      // Prevents column mismatch SKIP bugs when uploading mixed files (e.g. AK FEB + NURI ACE + ONLY ACE)!
      const canonicalHeaders = IMPORT_FIELDS.map((f) => f.label.replace(' *', ''));
      const canonicalMap: Record<string, string> = {};
      IMPORT_FIELDS.forEach((f, idx) => {
        canonicalMap[f.key] = canonicalHeaders[idx];
      });
      const normalizedRows: string[][] = [];

      for (const file of files) {
        totalSizeBytes += file.size;
        const lower = file.name.toLowerCase();
        const sheets: string[][][] = [];

        if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
          const XLSX = await import('xlsx');
          const buf = await file.arrayBuffer();
          const wb = XLSX.read(buf, { type: 'array' });
          for (const sheetName of wb.SheetNames) {
            const rows = XLSX.utils
              .sheet_to_json<unknown[]>(wb.Sheets[sheetName], { header: 1, defval: '', raw: false })
              .filter((r) => r.some((c) => String(c || '').trim() !== ''))
              .map((r) => r.map((c) => String(c ?? '').trim()));
            if (rows.length > 0) sheets.push(rows);
          }
        } else {
          const text = await file.text();
          const rows = text
            .split(/\r?\n/)
            .filter((l) => l.trim())
            .map((line) => line.split(',').map((c) => c.trim().replace(/^"|"$/g, '')));
          if (rows.length > 0) sheets.push(rows);
        }

        let fileRowsAdded = 0;
        for (const sheetMatrix of sheets) {
          const firstRow = sheetMatrix[0] || [];
          const row1LooksLikeData = firstRow.some((cell) => {
            const v = String(cell || '').trim();
            const digits = v.replace(/\D/g, '');
            const alnum = v.toUpperCase().replace(/[^A-Z0-9]/g, '');
            return (
              digits.length >= 10 ||
              /^[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{3,4}$/.test(alnum) ||
              (/^[A-Z0-9]{15,18}$/.test(alnum) && /\d/.test(alnum) && /[A-Z]/.test(alnum)) ||
              /^\d{1,4}[/-]\d{1,2}[/-]\d{1,4}$/.test(v)
            );
          });
          const useHeader = !row1LooksLikeData;
          const res = computeSheetMapping(sheetMatrix, useHeader);

          const fieldIdx = (key: string) => IMPORT_FIELDS.findIndex((f) => f.key === key);
          const idxName = fieldIdx('customer_name');
          const idxMob = fieldIdx('mobile_number');
          const idxVeh = fieldIdx('vehicle_number');
          const idxFuel = fieldIdx('fuel_type');
          const idxExp = fieldIdx('previous_expiry_date');
          const idxRem = fieldIdx('remarks');

          for (const r of res.dataRows) {
            const outRow = IMPORT_FIELDS.map((f) => {
              const colName = res.map[f.key];
              if (!colName) return '';
              const ci = res.headers.indexOf(colName);
              return ci >= 0 ? String(r[ci] || '').trim() : '';
            });

            // ROW-LEVEL SMART VALUE FALLBACK: scan EVERY cell in the row if any key field is blank!
            if (idxVeh >= 0 && !outRow[idxVeh]) {
              const hit = r.find((cell) => {
                const s = String(cell || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
                return /^[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{3,4}$/.test(s);
              });
              if (hit) outRow[idxVeh] = formatVehicleNumber(hit);
            }
            if (idxMob >= 0 && !outRow[idxMob]) {
              const hit = r.find((cell) => {
                const d = String(cell || '').replace(/\D/g, '');
                const ten = d.length >= 10 ? d.slice(-10) : '';
                return /^[6-9]\d{9}$/.test(ten);
              });
              if (hit) {
                const d = String(hit).replace(/\D/g, '');
                outRow[idxMob] = d.slice(-10);
              }
            } else if (idxMob >= 0 && outRow[idxMob]) {
              const d = outRow[idxMob].replace(/\D/g, '');
              if (d.length >= 10) outRow[idxMob] = d.slice(-10);
            }
            if (idxFuel >= 0 && !outRow[idxFuel]) {
              const hit = r.find((cell) => /\b(cng|diesel|petrol|electric|bov|lpg|hybrid)\b/i.test(String(cell || '')));
              if (hit) outRow[idxFuel] = String(hit).trim();
            }
            if (idxRem >= 0 && !outRow[idxRem]) {
              const hit = r.find((cell) => {
                const s = String(cell || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
                return /^[A-Z0-9]{15,18}$/.test(s) && /\d/.test(s) && /[A-Z]/.test(s);
              });
              if (hit) outRow[idxRem] = String(hit).toUpperCase().trim();
            }
            if (idxExp >= 0 && !outRow[idxExp]) {
              const hit = r.find((cell) => {
                const v = String(cell || '').trim();
                const m = v.match(/(\d{4})[/-]\d{1,2}[/-]\d{1,2}|\d{1,2}[/-]\d{1,2}[/-](202[5-9]|203\d)/);
                return Boolean(m && Number(m[1] || m[2]) >= 2025);
              });
              if (hit) outRow[idxExp] = String(hit).trim();
            }
            if (idxName >= 0 && !outRow[idxName]) {
              const hit = r.find((cell) => {
                const v = String(cell || '').trim();
                return (
                  v.length >= 3 &&
                  v.length <= 45 &&
                  /^[A-Za-z][A-Za-z\s./()'-]+$/.test(v) &&
                  !/(delhi|noida|gurgaon|gurugram|faridabad|ghaziabad|mumbai|jaipur|cargo|lcv|lgv|mgv|scv|3wt|cng|diesel|petrol|electric|bov|goods carrier|three wheeler|tata|bajaj|mahindra|maruti|pvt ltd|burari|rajpur)/i.test(v)
                );
              });
              if (hit) outRow[idxName] = String(hit).trim();
            }

            if (outRow.some(Boolean)) {
              normalizedRows.push(outRow);
              fileRowsAdded++;
            }
          }
        }

        loadedMeta.push({
          name: file.name,
          rows: fileRowsAdded,
          sizeKb: `${Math.max(1, Math.round(file.size / 1024))} KB`,
        });
      }

      if (normalizedRows.length === 0) {
        showCrmToast('Selected files contain no usable data rows', 'error');
        return;
      }

      setImportRawMatrix([canonicalHeaders, ...normalizedRows]);
      setImportFirstRowHeader(true);
      setCsvHeaders(canonicalHeaders);
      setCsvRows(normalizedRows);
      setFieldMap(canonicalMap);
      setImportFileList(loadedMeta);
      setImportFileMeta({
        name: `${files.length} files normalized & merged`,
        sizeKb: `${Math.max(1, Math.round(totalSizeBytes / 1024))} KB`,
      });
      setImportPreviewSearch('');

      showCrmToast(
        `All ${loadedMeta.length} files auto-mapped independently • ${normalizedRows.length} total rows ready!`,
        'success'
      );
    } catch {
      showCrmToast('Error reading Excel/CSV file(s)', 'error');
    }
  };

  const resetImportModal = () => {
    setCsvHeaders([]);
    setCsvRows([]);
    setFieldMap({});
    setImportFileMeta(null);
    setImportFileList([]);
    setImportProgress('');
    setImportPreviewSearch('');
    setImportDragActive(false);
    setImportRawMatrix([]);
    setImportFirstRowHeader(true);
  };

  const downloadSampleExcel = async () => {
    const XLSX = await import('xlsx');
    const sample = [
      ['Customer Name', 'Mobile Number', 'Vehicle Number', 'Vehicle Type', 'Brand', 'Model', 'Variant', 'Fuel Type', 'Previous Expiry Date', 'Last Policy Company', 'Remarks'],
      ['Rahul Sharma', '9876543210', 'DL-01-AB-1234', 'Four Wheeler', 'Maruti Suzuki', 'Dzire', 'VXI', 'CNG', '2027-01-31', 'ICICI Lombard', 'Sample row'],
    ];
    const ws = XLSX.utils.aoa_to_sheet(sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Insurance');
    XLSX.writeFile(wb, 'urgent-taxis-insurance-sample.xlsx');
    showCrmToast('Sample .xlsx template downloaded', 'info');
  };

  const handleRunImport = async () => {
    if (csvRows.length === 0) return;
    setImporting(true);
    try {
      const toClientIsoDate = (raw: string): string => {
        const s = String(raw || '').trim();
        if (!s || /^[-–—]+$/.test(s)) return '';
        if (/^(n\/?a|nil|none|null|not\s*fetch|not\s*fatch|pending|unknown|tbd)$/i.test(s)) return '';
        const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
        if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
        if (/^\d{5}(?:\.\d+)?$/.test(s)) {
          const serial = Math.floor(Number(s));
          if (serial > 25000 && serial < 75000) {
            return new Date(Date.UTC(1899, 11, 30) + serial * 86400000).toISOString().slice(0, 10);
          }
          return '';
        }
        const sep = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/);
        if (sep) {
          const a = Number(sep[1]);
          const b = Number(sep[2]);
          const twoDigit = sep[3].length === 2;
          let y = Number(sep[3]);
          if (twoDigit) y += y >= 70 ? 1900 : 2000;
          if (y >= 1990 && y <= 2100) {
            let d = a;
            let m = b;
            if (b > 12 && a <= 12) {
              m = a;
              d = b;
            } else if (a <= 12 && b <= 12 && twoDigit) {
              m = a;
              d = b;
            }
            const dt = new Date(Date.UTC(y, m - 1, d));
            if (dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d) {
              return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            }
          }
          return '';
        }
        return s;
      };

      const mapped = csvRows
        .map((row) => {
          const obj: Record<string, string> = {};
          for (const f of IMPORT_FIELDS) {
            const colName = fieldMap[f.key];
            if (!colName) continue;
            const idx = csvHeaders.indexOf(colName);
            if (idx >= 0) obj[f.key] = String(row[idx] || '').trim();
          }
          // Combine First Name + Last Name cleanly if both mapped
          if (obj.last_name) {
            obj.customer_name = [obj.customer_name, obj.last_name].filter(Boolean).join(' ').trim();
            delete obj.last_name;
          }
          // Clean formatted phone numbers like "(852) 720-9636" -> "8527209636"
          if (obj.mobile_number) {
            const digits = obj.mobile_number.replace(/\D/g, '');
            if (digits.length >= 10) obj.mobile_number = digits.slice(-10);
          }
          // Clean vehicle number formatting
          if (obj.vehicle_number) {
            obj.vehicle_number = formatVehicleNumber(obj.vehicle_number);
          }
          // Pre-sanitize dates client-side to save Cloudflare Worker CPU
          if (obj.registration_date) {
            obj.registration_date = toClientIsoDate(obj.registration_date);
          }
          if (obj.previous_expiry_date) {
            const cleanedExp = toClientIsoDate(obj.previous_expiry_date);
            if (!cleanedExp && !obj.last_policy_company && /(insurance|assurance|general|gic|ergo|lombard|allianz|aig|digit|acko|zurich|sompo|chola|reliance|iffco|shriram|national|oriental|united|new india|bajaj|hdfc|icici|tata|sbi|kotak|liberty|magma)/i.test(obj.previous_expiry_date)) {
              obj.last_policy_company = obj.previous_expiry_date;
            }
            obj.previous_expiry_date = cleanedExp;
          }
          return obj;
        })
        .filter((obj) => Boolean(obj.customer_name || obj.mobile_number || obj.vehicle_number));

      if (mapped.length === 0) {
        showCrmToast('No non-empty rows found to import', 'error');
        return;
      }

      // Larger batch (250 rows) reduces Worker invocations by 60% while keeping subrequests <= 4 per batch
      const chunkSize = 250;
      const totalBatches = Math.ceil(mapped.length / chunkSize);
      let totalInserted = 0;
      let totalMerged = 0;
      let totalSkipped = 0;

      for (let i = 0; i < mapped.length; i += chunkSize) {
        const batchNum = Math.floor(i / chunkSize) + 1;
        setImportProgress(`Batch ${batchNum}/${totalBatches}`);
        const chunk = mapped.slice(i, i + chunkSize);
        const res = await fetch('/api/admin/crm/insurance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'import_clients', rows: chunk }),
        });
        const d = await res.json();
        if (!res.ok || !d.success) {
          showCrmToast(d.message || `Error on batch ${batchNum}/${totalBatches}`, 'error');
          return;
        }
        totalInserted += Number(d.summary?.inserted) || 0;
        totalMerged += Number(d.summary?.merged) || 0;
        totalSkipped += Number(d.summary?.skipped) || 0;
      }

      setImportReport({
        filename: importFileMeta?.name || importFileList.map((f) => f.name).join(', ') || 'Insurance Sheet',
        summary: {
          total: mapped.length,
          created: totalInserted,
          updated: totalMerged,
          skipped: totalSkipped,
          failed: Math.max(0, mapped.length - (totalInserted + totalMerged + totalSkipped)),
        },
      });
      await loadData();
    } catch {
      showCrmToast('Error While Saving', 'error');
    } finally {
      setImporting(false);
      setImportProgress('');
    }
  };

  const handleQuickStatusChange = async (clientId: string, newStatus: string) => {
    try {
      const res = await fetch('/api/admin/crm/insurance', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: clientId, status: newStatus }),
      });
      const d = await res.json();
      if (!res.ok || !d.success) {
        showCrmToast(d.message || 'Error updating status', 'error');
        return;
      }
      setClients((prev) => prev.map((row) => (row.id === clientId ? { ...row, status: newStatus } : row)));
      showCrmToast(`Status updated to ${newStatus}`, 'success');
    } catch {
      showCrmToast('Error updating status', 'error');
    }
  };

  const counts = useMemo(() => {
    const map: Record<string, number> = {
      'Expiring Soon': 0,
      Interested: 0,
      'Quote Sent': 0,
      'Payment Pending': 0,
      'Policy Done': 0,
      'Done By Other': 0,
      'Not Interested': 0,
    };
    for (const c of clients) {
      map[c.status] = (map[c.status] || 0) + 1;
    }
    return map;
  }, [clients]);

  const getClientHandler = useCallback((c: InsuranceClientRow) => {
    const cQt = quotes.filter((q) => q.client_id === c.id);
    for (const q of cQt) {
      const m = parseQuoteMeta(q.notes, '');
      if (m.handled_by && m.handled_by.trim()) return m.handled_by.trim();
    }
    return String(c.assigned_staff_name || '').trim();
  }, [quotes]);

  const teamCounts = useMemo(() => {
    const map: Record<string, number> = {};
    let unassigned = 0;
    for (const c of clients) {
      const h = getClientHandler(c);
      if (!h) {
        unassigned++;
      } else {
        map[h] = (map[h] || 0) + 1;
      }
    }
    return { entries: Object.entries(map).sort((a, b) => b[1] - a[1]), unassigned };
  }, [clients, getClientHandler]);

  const teamOptions = useMemo(() => {
    const set = new Set<string>();
    if (staffName && staffName.trim()) set.add(staffName.trim());
    for (const c of clients) {
      const n = String(c.assigned_staff_name || '').trim();
      if (n) set.add(n);
    }
    for (const f of followups) {
      const n = String(f.staff_name || '').trim();
      if (n) set.add(n);
    }
    for (const q of quotes) {
      const m = parseQuoteMeta(q.notes, '');
      if (m.handled_by && m.handled_by.trim()) set.add(m.handled_by.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [staffName, clients, followups, quotes]);

  const handleQuickAssignCaller = async (clientId: string, newCaller: string) => {
    let finalName = newCaller.trim();
    if (newCaller === '__NEW__') {
      const entered = await adminPrompt({
        title: 'Add Calling Team Member',
        label: 'Enter new Calling Team member name:',
        placeholder: 'Full name',
        required: true,
        confirmText: 'Add Member',
      });
      if (!entered || !entered.trim()) return;
      finalName = formatTitleCase(entered);
    }
    try {
      const res = await fetch('/api/admin/crm/insurance', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: clientId, assigned_staff_name: finalName || null }),
      });
      const d = await res.json();
      if (!res.ok || !d.success) {
        showCrmToast(d.message || 'Error assigning caller', 'error');
        return;
      }
      setClients((prev) =>
        prev.map((row) => (row.id === clientId ? { ...row, assigned_staff_name: finalName } : row))
      );
      showCrmToast(finalName ? `Assigned to ${finalName}` : 'Caller unassigned', 'success');
    } catch {
      showCrmToast('Error assigning caller', 'error');
    }
  };

  const handleQuickVehicleTypeChange = async (clientId: string, newType: string) => {
    try {
      const res = await fetch('/api/admin/crm/insurance', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: clientId, vehicle_type: newType }),
      });
      const d = await res.json();
      if (!res.ok || !d.success) {
        showCrmToast(d.message || 'Error updating vehicle type', 'error');
        return;
      }
      setClients((prev) => prev.map((row) => (row.id === clientId ? { ...row, vehicle_type: newType } : row)));
      showCrmToast(`Vehicle type set to ${newType}`, 'success');
    } catch {
      showCrmToast('Error updating vehicle type', 'error');
    }
  };

  const handleQuickExpirySave = async (clientId: string, rawDate: string) => {
    const val = String(rawDate || '').trim();
    if (!val) {
      showCrmToast('Please select an expiry date first', 'error');
      return;
    }
    setSavingExpiryId(clientId);
    try {
      const res = await fetch('/api/admin/crm/insurance', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: clientId, previous_expiry_date: val }),
      });
      const d = await res.json();
      if (!res.ok || !d.success) {
        showCrmToast(d.message || 'Error saving expiry date', 'error');
        return;
      }
      setClients((prev) => prev.map((row) => (row.id === clientId ? { ...row, previous_expiry_date: val } : row)));
      setEditingExpiryId(null);
      setExpiryDrafts((prev) => {
        const next = { ...prev };
        delete next[clientId];
        return next;
      });
      showCrmToast(`Expiry date saved: ${val}`, 'success');
    } catch {
      showCrmToast('Error saving expiry date', 'error');
    } finally {
      setSavingExpiryId(null);
    }
  };

  const parseExpiryTs = (raw?: string | null): number | null => {
    if (!raw) return null;
    const s = String(raw).trim();
    if (!s) return null;
    // YYYY-MM-DD
    const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (iso) {
      return Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    }
    // DD-MM-YYYY or DD/MM/YYYY
    const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (dmy) {
      return Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
    }
    const parsed = Date.parse(s);
    if (!Number.isNaN(parsed)) {
      const d = new Date(parsed);
      return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    }
    return null;
  };

  const todayUtcTs = useMemo(() => getLocalTodayTs(), []);

  const isCallbackDueClient = useCallback((c: InsuranceClientRow): boolean => {
    if (c.status === 'Policy Done' || c.status === 'Done By Other' || c.status === 'Not Interested') return false;
    const todayIso = getLocalTodayIso();
    const lastNext = c.next_followup_date || '';
    if (lastNext && lastNext <= todayIso) return true;
    return false;
  }, []);

  const queueCounts = useMemo(() => {
    let upcoming = 0;
    let callback = 0;
    let expired = 0;
    let missing = 0;
    for (const c of clients) {
      if (isCallbackDueClient(c)) callback++;
      const ts = parseExpiryTs(c.previous_expiry_date);
      if (ts === null) missing++;
      else if (ts >= todayUtcTs) upcoming++;
      else expired++;
    }
    return { upcoming, callback, expired, missing, all: clients.length };
  }, [clients, todayUtcTs, isCallbackDueClient]);

  // If the default "Active / Upcoming Expiry" tab has 0 records after load,
  // auto-switch ONCE so existing Expired/Missing/All leads are immediately visible.
  // If Phase 2 background hydration later brings UPCOMING leads, switch back automatically.
  const hasAutoSwitchedQueueRef = useRef(false);
  const autoSwitchedDueToEmptyRef = useRef(false);
  useEffect(() => {
    if (loading || clients.length === 0) return;
    if (!hasAutoSwitchedQueueRef.current) {
      hasAutoSwitchedQueueRef.current = true;
      if (expiryQueueTab === 'UPCOMING' && queueCounts.upcoming === 0) {
        autoSwitchedDueToEmptyRef.current = true;
        setExpiryQueueTab(queueCounts.expired > 0 ? 'EXPIRED' : 'ALL');
      }
      return;
    }
    if (autoSwitchedDueToEmptyRef.current && queueCounts.upcoming > 0) {
      autoSwitchedDueToEmptyRef.current = false;
      setExpiryQueueTab('UPCOMING');
    }
  }, [loading, clients.length, expiryQueueTab, queueCounts.upcoming, queueCounts.expired]);

  const queueScopedClients = useMemo(() => {
    if (expiryQueueTab === 'ALL') return clients;
    return clients.filter((c) => {
      if (expiryQueueTab === 'CALLBACK') return isCallbackDueClient(c);
      const ts = parseExpiryTs(c.previous_expiry_date);
      if (expiryQueueTab === 'MISSING') return ts === null;
      if (expiryQueueTab === 'UPCOMING') return ts !== null && ts >= todayUtcTs;
      if (expiryQueueTab === 'EXPIRED') return ts !== null && ts < todayUtcTs;
      return true;
    });
  }, [clients, expiryQueueTab, todayUtcTs, isCallbackDueClient]);

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const v of VEHICLE_CATEGORIES) map[v.key] = 0;
    for (const c of queueScopedClients) {
      const cat = classifyVehicleCategory(c);
      map[cat] = (map[cat] || 0) + 1;
    }
    return map;
  }, [queueScopedClients]);

  const filtered = useMemo(() => {
    const todayTs = todayUtcTs;
    const q = search.trim().toLowerCase();
    const qCompact = q.replace(/[^a-z0-9]/g, '');
    // When searching, search across ALL tabs so leads like DL-01-ZC-3613 are always found immediately
    const sourceList = q ? clients : queueScopedClients;

    const list = sourceList.filter((c) => {
      if (!q && statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (!q && vehicleCategoryFilter !== 'ALL' && classifyVehicleCategory(c) !== vehicleCategoryFilter) return false;
      if (!q && deskQuickFilter !== 'ALL') {
        const pd = (c.policy_done_data || {}) as Record<string, unknown>;
        const hasRc = Boolean(c.rc_collected || pd.rc_url);
        const hasPol = Boolean(c.last_policy_collected || pd.prev_policy_url);
        const qCount = quotes.filter((qt) => qt.client_id === c.id).length;
        const waMap = (pd.wa_history && typeof pd.wa_history === 'object') ? (pd.wa_history as Record<string, unknown>) : {};
        const hasWa = Object.keys(waMap).length > 0;
        if (deskQuickFilter === 'NO_QUOTE' && qCount > 0) return false;
        if (deskQuickFilter === 'HAS_QUOTE' && qCount === 0) return false;
        if (deskQuickFilter === 'DOCS_READY' && !(hasRc && hasPol)) return false;
        if (deskQuickFilter === 'DOCS_PENDING' && hasRc && hasPol) return false;
        if (deskQuickFilter === 'WA_SENT' && !hasWa) return false;
      }
      if (!q && expiryWindowFilter !== 'ALL') {
        const ts = parseExpiryTs(c.previous_expiry_date);
        const days = ts !== null ? Math.round((ts - todayTs) / 86400000) : null;
        if (expiryWindowFilter === 'MISSING' && ts !== null) return false;
        if (expiryWindowFilter === 'EXPIRED' && (days === null || days >= 0)) return false;
        if (expiryWindowFilter === 'TODAY' && days !== 0) return false;
        if (expiryWindowFilter === 'NEXT_7' && (days === null || days < 0 || days > 7)) return false;
        if (expiryWindowFilter === 'NEXT_30' && (days === null || days < 0 || days > 30)) return false;
      }
      const h = getClientHandler(c);
      if (!q && teamFilter === 'UNASSIGNED' && h) return false;
      if (!q && teamFilter !== 'ALL' && teamFilter !== 'UNASSIGNED' && h !== teamFilter) return false;
      if (!q) return true;
      const vehRaw = String(c.vehicle_number || '').toLowerCase();
      const vehCompact = vehRaw.replace(/[^a-z0-9]/g, '');
      const mobRaw = String(c.mobile_number || '');
      const mobCompact = mobRaw.replace(/\D/g, '');
      return (
        String(c.customer_name || '').toLowerCase().includes(q) ||
        mobRaw.includes(q) ||
        (qCompact.length >= 3 && mobCompact.includes(qCompact)) ||
        vehRaw.includes(q) ||
        (qCompact.length >= 3 && vehCompact.includes(qCompact)) ||
        h.toLowerCase().includes(q)
      );
    });

    // Order: 1) Upcoming/Current (Today -> Tomorrow -> Next), 2) Recently Expired (newest lapsed first), 3) No Expiry Set
    return [...list].sort((a, b) => {
      const ta = parseExpiryTs(a.previous_expiry_date);
      const tb = parseExpiryTs(b.previous_expiry_date);
      const tierA = ta === null ? 2 : ta >= todayTs ? 0 : 1;
      const tierB = tb === null ? 2 : tb >= todayTs ? 0 : 1;
      if (tierA !== tierB) return tierA - tierB;
      if (tierA === 0 && ta !== null && tb !== null) return ta - tb; // Soonest upcoming first
      if (tierA === 1 && ta !== null && tb !== null) return tb - ta; // Most recently expired first
      return String(a.customer_name || '').localeCompare(String(b.customer_name || ''));
    });
  }, [clients, queueScopedClients, statusFilter, vehicleCategoryFilter, deskQuickFilter, quotes, expiryWindowFilter, teamFilter, search, getClientHandler, todayUtcTs]);

  const policiesSummary = useMemo(() => {
    const rows = clients
      .filter((c) => {
        const pd = (c.policy_done_data || {}) as Record<string, unknown>;
        return c.status === 'Policy Done' || Boolean(String(pd.policy_number || '').trim());
      })
      .map((c) => {
        const pd = (c.policy_done_data || {}) as Record<string, unknown>;
        const premium = Number(pd.premium_paid) || 0;
        const custPaid = Number(pd.customer_payment) || 0;
        const discount = Number(pd.discount) || 0;
        const profit = Number(pd.our_profit) || 0;
        const payoutExp = Number(pd.payout_expected) || 0;
        const payoutRec = Number(pd.payout_received) || 0;
        const payoutPend = Math.max(0, payoutExp - payoutRec);
        const policyCost = Math.max(0, premium - payoutExp);
        return {
          client: c,
          policyCompany: String(pd.policy_company || c.last_policy_company || '—'),
          policyNumber: String(pd.policy_number || '—'),
          startDate: String(pd.policy_start_date || ''),
          expiryDate: String(pd.policy_expiry_date || c.previous_expiry_date || ''),
          paymentStatus: String(pd.payment_status || 'Paid'),
          payoutBasis: String(pd.payout_basis || 'NET'),
          payoutAccount: String(pd.payout_account || '—'),
          payoutExpectedDate: String(pd.payout_expected_date || ''),
          payoutReceivedDate: String(pd.payout_received_date || ''),
          payoutUtr: String(pd.payout_utr || ''),
          payoutStatus: String(pd.payout_status || (payoutPend === 0 && payoutExp > 0 ? 'Received' : 'Pending')),
          policyUrl: String(pd.policy_url || ''),
          premium,
          policyCost,
          custPaid,
          discount,
          profit,
          payoutExp,
          payoutRec,
          payoutPend,
        };
      });
    const totals = rows.reduce(
      (acc, r) => ({
        premium: acc.premium + r.premium,
        custPaid: acc.custPaid + r.custPaid,
        discount: acc.discount + r.discount,
        profit: acc.profit + r.profit,
        payoutExp: acc.payoutExp + r.payoutExp,
        payoutRec: acc.payoutRec + r.payoutRec,
        payoutPend: acc.payoutPend + r.payoutPend,
      }),
      { premium: 0, custPaid: 0, discount: 0, profit: 0, payoutExp: 0, payoutRec: 0, payoutPend: 0 }
    );
    return { rows, totals };
  }, [clients]);

  const waReminders = useMemo(() => {
    const todayTs = todayUtcTs;
    return clients
      .filter((c) => c.status !== 'Policy Done' && c.status !== 'Done By Other' && c.status !== 'Not Interested')
      .map((c) => {
        const ts = parseExpiryTs(c.previous_expiry_date);
        if (ts === null) return null;
        const daysLeft = Math.round((ts - todayTs) / 86400000);
        const stage = getRenewalStage(daysLeft);
        if (!stage) return null;
        return { client: c, daysLeft, stage, message: buildRenewalWaMessage(c, daysLeft) };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [clients, todayUtcTs]);

  const filteredWaReminders = useMemo(() => {
    if (waStageFilter === 'ALL') return waReminders;
    return waReminders.filter((r) => r.stage.key === waStageFilter);
  }, [waReminders, waStageFilter]);

  // O(1) lookup maps so typing/filtering with 2,000+ rows stays instant 60fps
  const followupsByClient = useMemo(() => {
    const map = new Map<string, FollowupRow[]>();
    for (const f of followups) {
      const list = map.get(f.client_id);
      if (list) list.push(f);
      else map.set(f.client_id, [f]);
    }
    return map;
  }, [followups]);

  const quotesByClient = useMemo(() => {
    const map = new Map<string, QuoteRow[]>();
    for (const q of quotes) {
      const list = map.get(q.client_id);
      if (list) list.push(q);
      else map.set(q.client_id, [q]);
    }
    return map;
  }, [quotes]);

  const clientsById = useMemo(() => {
    const map = new Map<string, InsuranceClientRow>();
    for (const c of clients) map.set(c.id, c);
    return map;
  }, [clients]);

  const dailyReport = useMemo(() => {
    const isNoAnswer = (resp: string) => {
      const r = resp.toLowerCase();
      return r.includes('switched off') || r.includes('not reachable') || r.includes('no answer') || r.includes('busy');
    };
    const isCallLater = (resp: string) => {
      const r = resp.toLowerCase();
      return r.includes('call later') || r.includes('call back') || r.includes('follow');
    };
    const isInterested = (resp: string) => resp.toLowerCase() === 'interested';
    const isClosed = (resp: string) => {
      const r = resp.toLowerCase();
      return r.includes('already done') || r.includes('done by other') || r.includes('not interested');
    };

    const assignedByStaff = new Map<string, number>();
    const activeAssignedByStaff = new Map<string, number>();
    for (const c of clients) {
      const h = (c.assigned_staff_name || '').trim() || 'Unassigned';
      assignedByStaff.set(h, (assignedByStaff.get(h) || 0) + 1);
      if (c.status !== 'Policy Done' && c.status !== 'Done By Other' && c.status !== 'Not Interested') {
        activeAssignedByStaff.set(h, (activeAssignedByStaff.get(h) || 0) + 1);
      }
    }

    const matchingFus = followups.filter((f) => {
      if (reportAllDates) return true;
      return String(f.followup_date || '').slice(0, 10) === reportDate;
    });

    const summary = {
      totalCalls: matchingFus.length,
      responded: 0,
      interested: 0,
      callLater: 0,
      noAnswer: 0,
      closed: 0,
    };

    const staffMap = new Map<string, {
      staff: string;
      assigned: number;
      activeAssigned: number;
      calls: number;
      calledClientIds: Set<string>;
      responded: number;
      interested: number;
      callLater: number;
      noAnswer: number;
      closed: number;
    }>();

    const ensureStaff = (name: string) => {
      const key = name.trim() || 'Unassigned';
      let entry = staffMap.get(key);
      if (!entry) {
        entry = {
          staff: key,
          assigned: assignedByStaff.get(key) || 0,
          activeAssigned: activeAssignedByStaff.get(key) || 0,
          calls: 0,
          calledClientIds: new Set<string>(),
          responded: 0,
          interested: 0,
          callLater: 0,
          noAnswer: 0,
          closed: 0,
        };
        staffMap.set(key, entry);
      }
      return entry;
    };

    for (const [staffNameKey] of assignedByStaff) {
      if (staffNameKey !== 'Unassigned') ensureStaff(staffNameKey);
    }

    for (const f of matchingFus) {
      const resp = String(f.response || '').trim();
      const staff = String(f.staff_name || clientsById.get(f.client_id)?.assigned_staff_name || 'Unassigned').trim() || 'Unassigned';
      const row = ensureStaff(staff);
      row.calls += 1;
      row.calledClientIds.add(f.client_id);

      if (isNoAnswer(resp)) {
        summary.noAnswer += 1;
        row.noAnswer += 1;
      } else {
        summary.responded += 1;
        row.responded += 1;
      }
      if (isInterested(resp)) {
        summary.interested += 1;
        row.interested += 1;
      }
      if (isCallLater(resp)) {
        summary.callLater += 1;
        row.callLater += 1;
      }
      if (isClosed(resp)) {
        summary.closed += 1;
        row.closed += 1;
      }
    }

    const staffRows = Array.from(staffMap.values())
      .map((r) => ({
        ...r,
        pending: Math.max(0, r.activeAssigned - r.calledClientIds.size),
      }))
      .sort((a, b) => b.calls - a.calls || b.assigned - a.assigned);

    const callLogs = matchingFus
      .map((f) => {
        const client = clientsById.get(f.client_id) || null;
        const staff = String(f.staff_name || client?.assigned_staff_name || 'Unassigned').trim() || 'Unassigned';
        return { followup: f, client, staff };
      })
      .filter((x) => reportStaffFilter === 'ALL' || x.staff === reportStaffFilter)
      .sort((a, b) => String(b.followup.followup_date || '').localeCompare(String(a.followup.followup_date || '')));

    const todayCallsCount = followups.filter((f) => String(f.followup_date || '').slice(0, 10) === getLocalTodayIso()).length;

    return { summary, staffRows, callLogs, todayCallsCount };
  }, [followups, clients, clientsById, reportDate, reportAllDates, reportStaffFilter]);

  const exportDailyReportExcel = async () => {
    const XLSX = await import('xlsx');
    const label = reportAllDates ? 'all-dates' : reportDate;
    const summarySheetRows = dailyReport.staffRows.map((r) => ({
      'Team Member': r.staff,
      'Assigned Leads': r.assigned,
      'Active Assigned': r.activeAssigned,
      'Calls Made': r.calls,
      'Responded': r.responded,
      'Interested': r.interested,
      'Call Later': r.callLater,
      'No Answer / Off': r.noAnswer,
      'Closed': r.closed,
      'Pending Calls': r.pending,
    }));
    const logSheetRows = dailyReport.callLogs.map(({ followup, client, staff }) => ({
      'Date': followup.followup_date,
      'Team Member': staff,
      'Customer Name': client ? formatTitleCase(client.customer_name) : '—',
      'Mobile': client?.mobile_number || '—',
      'Vehicle Number': client?.vehicle_number || '—',
      'Follow-up #': `FU ${followup.followup_number}`,
      'Response': followup.response,
      'Remarks / Result': followup.remarks || '',
      'Next Follow-up Date': followup.next_followup_date || '',
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summarySheetRows), 'Team Summary');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(logSheetRows), 'Call Log');
    XLSX.writeFile(wb, `insurance-daily-report-${label}.xlsx`);
    showCrmToast(`Daily report exported (${dailyReport.callLogs.length} calls)`, 'success');
  };

  // Searchable Insurer & Broker/RM dropdown options (clean company names ONLY, no numbers!)
  const insurerOptions = useMemo(() => {
    const set = new Set<string>(INDIAN_INSURANCE_COMPANIES);
    for (const c of clients) {
      const n = cleanInsurerNameOnly(String(c.last_policy_company || ''));
      if (n) set.add(n);
      const pd = (c.policy_done_data || {}) as Record<string, unknown>;
      const pn = cleanInsurerNameOnly(String(pd.policy_company || ''));
      if (pn) set.add(pn);
    }
    for (const q of quotes) {
      const n = cleanInsurerNameOnly(String(q.insurer_company || ''));
      if (n) set.add(n);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [clients, quotes]);

  const brokerOptions = useMemo(() => {
    const phoneMap = new Map<string, string>();
    const brokerByRm = new Map<string, string>();
    const managerByBroker = new Map<string, { managerName: string; managerPhone: string; managerWhatsapp: string }>();
    const names = new Set<string>(INSURANCE_PLATFORMS);
    const directory: Array<{ key: string; brokerName: string; rmName: string; phone: string }> = [];
    const seen = new Set<string>();

    // First priority: pre-saved Broker Directory (allows updating Manager Name, Calling & WhatsApp anytime)
    for (const entry of brokerDirectory) {
      const b = entry.brokerName.trim();
      if (!b) continue;
      names.add(b);
      const wa = (entry.managerWhatsapp || entry.managerPhone || '').trim();
      managerByBroker.set(b.toLowerCase(), {
        managerName: entry.managerName.trim(),
        managerPhone: entry.managerPhone.trim(),
        managerWhatsapp: wa,
      });
      if (entry.managerName.trim()) {
        if (entry.managerPhone.trim()) phoneMap.set(entry.managerName.trim().toLowerCase(), entry.managerPhone.trim());
        brokerByRm.set(entry.managerName.trim().toLowerCase(), b);
        const key = `${b.toLowerCase()}|${entry.managerName.trim().toLowerCase()}|${entry.managerPhone.trim()}`;
        if (!seen.has(key)) {
          seen.add(key);
          directory.push({ key, brokerName: b, rmName: entry.managerName.trim(), phone: entry.managerPhone.trim() });
        }
      }
    }

    for (const q of quotes) {
      const m = parseQuoteMeta(q.notes, '');
      const bn = String(m.provider_name || '').trim();
      const plat = String(q.platform_name || '').trim() || 'Noori Insurance';
      const ph = String(m.provider_phone || '').trim();
      if (bn) {
        names.add(bn);
        if (ph && !phoneMap.has(bn.toLowerCase())) phoneMap.set(bn.toLowerCase(), ph);
        if (!brokerByRm.has(bn.toLowerCase())) brokerByRm.set(bn.toLowerCase(), plat);
        if (!managerByBroker.has(plat.toLowerCase()) || !managerByBroker.get(plat.toLowerCase())?.managerName) {
          managerByBroker.set(plat.toLowerCase(), { managerName: bn, managerPhone: ph, managerWhatsapp: ph });
        }
        const key = `${plat.toLowerCase()}|${bn.toLowerCase()}|${ph}`;
        if (!seen.has(key)) {
          seen.add(key);
          directory.push({ key, brokerName: plat, rmName: bn, phone: ph });
        }
      }
    }
    for (const p of INSURANCE_PLATFORMS) {
      const savedMgr = managerByBroker.get(p.toLowerCase());
      const rm = savedMgr?.managerName || p;
      const ph = savedMgr?.managerPhone || phoneMap.get(p.toLowerCase()) || '';
      const key = `${p.toLowerCase()}|${rm.toLowerCase()}|${ph}`;
      if (!seen.has(key)) {
        seen.add(key);
        directory.push({ key, brokerName: p, rmName: rm, phone: ph });
      }
    }
    return {
      list: Array.from(names).sort((a, b) => a.localeCompare(b)),
      phoneMap,
      brokerByRm,
      managerByBroker,
      directory,
    };
  }, [quotes, brokerDirectory]);

  const exportFilteredForLive = async () => {
    if (filtered.length === 0) {
      showCrmToast('No records to export', 'error');
      return;
    }
    const XLSX = await import('xlsx');
    const headers = [
      'Customer Name',
      'Mobile Number',
      'Vehicle Number',
      'Vehicle Type',
      'Brand',
      'Model',
      'Variant',
      'Fuel Type',
      'Previous Expiry Date',
      'Last Policy Company',
      'Assigned Caller',
      'Status',
      'Remarks',
      'Policy Number',
      'Policy Start Date',
      'Total Premium',
      'Discount',
      'Payout Expected',
      'Payout Received',
      'Our Profit',
      'Payout Account',
      'UTR Ref',
    ];
    const rows = filtered.map((c) => {
      const pd = (c.policy_done_data || {}) as Record<string, unknown>;
      return [
        formatTitleCase(c.customer_name),
        c.mobile_number || '',
        c.vehicle_number || '',
        classifyVehicleCategory(c),
        c.brand || '',
        c.model || '',
        c.variant || '',
        c.fuel_type || '',
        c.previous_expiry_date || '',
        c.last_policy_company || '',
        c.assigned_staff_name || '',
        c.status || '',
        c.remarks || '',
        String(pd.policy_number || ''),
        String(pd.policy_start_date || ''),
        String(pd.premium_paid ?? ''),
        String(pd.discount ?? ''),
        String(pd.payout_expected ?? ''),
        String(pd.payout_received ?? ''),
        String(pd.our_profit ?? ''),
        String(pd.payout_account || ''),
        String(pd.payout_utr || ''),
      ];
    });
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Insurance_Live_Export');
    const stamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `urgent-taxis-insurance-live-${stamp}.xlsx`);
    showCrmToast(`Exported ${filtered.length} records (.xlsx) — ready for Live Import!`, 'success');
  };

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageStart = (safePage - 1) * pageSize;
  const pageEnd = Math.min(filtered.length, pageStart + pageSize);
  const visibleClients = useMemo(
    () => filtered.slice(pageStart, pageStart + pageSize),
    [filtered, pageStart, pageSize]
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, vehicleCategoryFilter, deskQuickFilter, expiryQueueTab, expiryWindowFilter, teamFilter, search, pageSize]);

  // Global parent-child modal stack: close topmost child first on Escape, lock body scroll
  const hasAnyModalOpen = Boolean(workspaceClient || policyClient || docsClient || showImport || activeClient || quoteClient);
  const closeWorkspace = useCallback(() => {
    setPolicyClient(null);
    setDocsClient(null);
    setActiveClient(null);
    setQuoteClient(null);
    setWorkspaceClient(null);
  }, []);

  useEffect(() => {
    if (!hasAnyModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const active = document.activeElement as HTMLElement | null;
      const kbInset = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--ut-keyboard-inset') || '0', 10) || 0;
      if (active && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)) {
        e.preventDefault();
        active.blur();
        return;
      }
      if (kbInset > 0) {
        e.preventDefault();
        return;
      }
      if (quoteClient) { setQuoteClient(null); return; }
      if (activeClient) { setActiveClient(null); return; }
      if (policyClient) { setPolicyClient(null); return; }
      if (docsClient) { setDocsClient(null); return; }
      if (showImport) { setShowImport(false); return; }
      if (workspaceClient) { closeWorkspace(); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [hasAnyModalOpen, quoteClient, activeClient, policyClient, docsClient, showImport, workspaceClient, closeWorkspace]);

  return (
    <div className="space-y-2 max-w-full mx-auto">
      <datalist id="crm-indian-insurers">
        {insurerOptions.map((ins) => (
          <option key={ins} value={ins} />
        ))}
      </datalist>
      <datalist id="crm-broker-names">
        {brokerOptions.list.map((b) => (
          <option key={b} value={b} />
        ))}
      </datalist>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <h1 className="text-lg font-extrabold text-slate-900 flex items-center gap-1.5">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            Insurance CRM
          </h1>
          <span className="hidden sm:inline text-[11px] text-slate-500 truncate">
            Excel/CSV import • Follow-up 1–5 • Multi-quotes • Payout tracker
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto max-w-full pb-1">
          <button type="button" onClick={() => void loadData()} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-[11px] font-extrabold text-slate-700 whitespace-nowrap shrink-0 cursor-pointer">
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowDailyReportPanel((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-extrabold whitespace-nowrap shrink-0 transition cursor-pointer ${
              showDailyReportPanel
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-blue-50 hover:bg-blue-100 text-blue-800 border-blue-200'
            }`}
            title="Daily Team Calling & Response Report"
          >
            <UserCheck className="w-3.5 h-3.5" />
            Daily Report ({dailyReport.todayCallsCount})
          </button>
          <button
            type="button"
            onClick={() => setShowWaPanel((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-extrabold whitespace-nowrap shrink-0 transition cursor-pointer ${
              showWaPanel
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-green-50 hover:bg-green-100 text-green-800 border-green-200'
            }`}
          >
            <MessageCircle className="w-3.5 h-3.5" />
            WA Reminders ({waReminders.length})
          </button>
          <button
            type="button"
            onClick={() => setShowPoliciesPanel((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-extrabold whitespace-nowrap shrink-0 transition cursor-pointer ${
              showPoliciesPanel
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Policies &amp; Profit ({policiesSummary.rows.length})
          </button>
          <button
            type="button"
            onClick={exportFilteredForLive}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-[11px] font-extrabold whitespace-nowrap shrink-0 transition cursor-pointer"
            title="Export filtered records to Excel for 1-click Live CRM import (keeps Local & Production safely isolated)"
          >
            <Download className="w-3.5 h-3.5" /> Export for Live
          </button>
          <button type="button" onClick={() => { resetImportModal(); setShowImport(true); }} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-extrabold whitespace-nowrap shrink-0 cursor-pointer">
            <FileSpreadsheet className="w-3.5 h-3.5" /> Import Excel / CSV
          </button>
          <button type="button" onClick={() => { setForm(emptyClient(staffName)); setShowAdd(true); }} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-extrabold whitespace-nowrap shrink-0 cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> Add Lead &amp; Quote
          </button>
        </div>
      </div>

      {migrationPending && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          Insurance CRM tables require additive migration <code className="font-mono bg-amber-100 px-1 rounded">035_urgent_taxis_crm_master.sql</code>.
        </div>
      )}

      {/* Daily Team Calling & Performance Report */}
      {showDailyReportPanel && (
        <div className="bg-white border border-blue-200 rounded-2xl p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-blue-600" />
                Daily Team Calling &amp; Response Report
              </h2>
              <p className="text-[11px] text-slate-500">
                Aaj kitni calls hui, kitne customers ne respond kiya, kitno ne Call Later bola — har team member ka live result.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => { setReportAllDates(false); setReportDate(getLocalTodayIso()); }}
                className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
                  !reportAllDates && reportDate === getLocalTodayIso()
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => {
                  const d = new Date();
                  d.setDate(d.getDate() - 1);
                  const yest = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                  setReportAllDates(false);
                  setReportDate(yest);
                }}
                className="px-2.5 py-1 rounded-lg border font-bold bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 cursor-pointer"
              >
                Yesterday
              </button>
              <ModernDatePicker
                value={reportDate}
                onChange={(val) => { setReportAllDates(false); setReportDate(val); }}
                placeholder="Report Date"
                className="w-36"
              />
              <button
                type="button"
                onClick={() => setReportAllDates((v) => !v)}
                className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
                  reportAllDates
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                All Dates
              </button>
              <button
                type="button"
                onClick={exportDailyReportExcel}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold cursor-pointer"
              >
                <Download className="w-3 h-3" /> Export .xlsx
              </button>
              <button
                type="button"
                onClick={() => setShowDailyReportPanel(false)}
                className="p-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-500 cursor-pointer"
                title="Close report"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 5 Pastel Summary KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-xs">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
              <p className="text-[10px] font-bold text-slate-500 uppercase">Total Calls Made</p>
              <p className="text-lg font-black text-slate-900">{dailyReport.summary.totalCalls}</p>
            </div>
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5">
              <p className="text-[10px] font-bold text-emerald-700 uppercase">Customers Responded</p>
              <p className="text-lg font-black text-emerald-800">{dailyReport.summary.responded}</p>
            </div>
            <div className="rounded-xl bg-sky-50 border border-sky-200 p-2.5">
              <p className="text-[10px] font-bold text-sky-700 uppercase">Interested</p>
              <p className="text-lg font-black text-sky-800">{dailyReport.summary.interested}</p>
            </div>
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5">
              <p className="text-[10px] font-bold text-amber-700 uppercase">Call Later / Back</p>
              <p className="text-lg font-black text-amber-800">{dailyReport.summary.callLater}</p>
            </div>
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5">
              <p className="text-[10px] font-bold text-rose-700 uppercase">No Answer / Off</p>
              <p className="text-lg font-black text-rose-800">{dailyReport.summary.noAnswer}</p>
            </div>
          </div>

          {/* WeConnect-Style Daily & Monthly Target vs Achievement */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px]">
            {(() => {
              const callPct = dailyCallTarget > 0 ? Math.min(100, Math.round((dailyReport.summary.totalCalls / dailyCallTarget) * 100)) : 0;
              const connPct = dailyReport.summary.totalCalls > 0 ? Math.round((dailyReport.summary.responded / dailyReport.summary.totalCalls) * 100) : 0;
              const monthPrefix = getLocalTodayIso().slice(0, 7);
              const monthPolicies = policiesSummary.rows.filter((r) => String(r.startDate || '').startsWith(monthPrefix)).length;
              const polPct = monthlyPolicyTarget > 0 ? Math.min(100, Math.round((monthPolicies / monthlyPolicyTarget) * 100)) : 0;
              return (
                <>
                  <div className="rounded-xl bg-blue-50/50 border border-blue-200/80 p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-blue-900">Daily Call Target vs Achievement</span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-slate-500">Target:</span>
                        <input
                          type="number"
                          min={1}
                          value={dailyCallTarget}
                          onChange={(e) => setDailyCallTarget(Math.max(1, Number(e.target.value) || 50))}
                          className="w-14 rounded border border-blue-200 bg-white px-1.5 py-0.5 text-[10px] font-bold text-center"
                        />
                      </div>
                    </div>
                    <div className="h-2 w-full rounded-full bg-blue-100 overflow-hidden">
                      <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${callPct}%` }} />
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-semibold">
                      <span className="text-blue-800">{dailyReport.summary.totalCalls} / {dailyCallTarget} calls ({callPct}%)</span>
                      <span className="text-emerald-700">Connected Rate: {connPct}% · Due Callbacks: {queueCounts.callback}</span>
                    </div>
                  </div>
                  <div className="rounded-xl bg-emerald-50/50 border border-emerald-200/80 p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-emerald-900">Monthly Policy Target ({monthPrefix})</span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-slate-500">Target:</span>
                        <input
                          type="number"
                          min={1}
                          value={monthlyPolicyTarget}
                          onChange={(e) => setMonthlyPolicyTarget(Math.max(1, Number(e.target.value) || 30))}
                          className="w-14 rounded border border-emerald-200 bg-white px-1.5 py-0.5 text-[10px] font-bold text-center"
                        />
                      </div>
                    </div>
                    <div className="h-2 w-full rounded-full bg-emerald-100 overflow-hidden">
                      <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${polPct}%` }} />
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-semibold">
                      <span className="text-emerald-800">{monthPolicies} / {monthlyPolicyTarget} policies ({polPct}%)</span>
                      <span className="text-indigo-700">Total Profit: {formatINR(policiesSummary.totals.profit)}</span>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>

          {/* Team Member Summary Table */}
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-[11px] min-w-[680px]">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[10px]">
                <tr>
                  <th className="p-2 text-left font-bold">Team Member</th>
                  <th className="p-2 text-center font-bold">Assigned</th>
                  <th className="p-2 text-center font-bold">Calls</th>
                  <th className="p-2 text-center font-bold text-emerald-700">Responded</th>
                  <th className="p-2 text-center font-bold text-sky-700">Interested</th>
                  <th className="p-2 text-center font-bold text-amber-700">Call Later</th>
                  <th className="p-2 text-center font-bold text-rose-700">No Ans / Off</th>
                  <th className="p-2 text-center font-bold">Closed</th>
                  <th className="p-2 text-center font-bold text-indigo-700">Pending</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dailyReport.staffRows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-4 text-center text-slate-400">
                      Abhi koi call ya assigned team member nahi mila. Lead par caller assign karke Follow-up log karein!
                    </td>
                  </tr>
                ) : (
                  dailyReport.staffRows.map((r) => (
                    <tr
                      key={r.staff}
                      onClick={() => setReportStaffFilter(reportStaffFilter === r.staff ? 'ALL' : r.staff)}
                      className={`cursor-pointer transition ${
                        reportStaffFilter === r.staff ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      }`}
                      title="Click to filter call log for this member"
                    >
                      <td className="p-2 font-extrabold text-slate-800">{r.staff}</td>
                      <td className="p-2 text-center font-semibold">{r.assigned}</td>
                      <td className="p-2 text-center font-black text-slate-900">{r.calls}</td>
                      <td className="p-2 text-center font-bold text-emerald-700">{r.responded}</td>
                      <td className="p-2 text-center font-bold text-sky-700">{r.interested}</td>
                      <td className="p-2 text-center font-bold text-amber-700">{r.callLater}</td>
                      <td className="p-2 text-center font-bold text-rose-700">{r.noAnswer}</td>
                      <td className="p-2 text-center font-semibold text-slate-600">{r.closed}</td>
                      <td className="p-2 text-center font-bold text-indigo-700">{r.pending}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Detailed Call Log */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-extrabold text-slate-800">
                Detailed Call Log ({dailyReport.callLogs.length})
                {reportStaffFilter !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setReportStaffFilter('ALL')}
                    className="ml-2 px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 text-[10px] font-bold hover:bg-blue-200 cursor-pointer"
                  >
                    {reportStaffFilter} ✕
                  </button>
                )}
              </span>
              <span className="text-[10px] text-slate-500">
                {reportAllDates ? 'Showing all dates' : `Date: ${reportDate}`}
              </span>
            </div>
            <div className="max-h-64 overflow-y-auto overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-[11px] min-w-[740px]">
                <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] sticky top-0">
                  <tr>
                    <th className="p-2 text-left font-bold">Date</th>
                    <th className="p-2 text-left font-bold">Team Member</th>
                    <th className="p-2 text-left font-bold">Customer &amp; Phone</th>
                    <th className="p-2 text-left font-bold">Vehicle</th>
                    <th className="p-2 text-left font-bold">Response</th>
                    <th className="p-2 text-left font-bold">Remarks / Result</th>
                    <th className="p-2 text-left font-bold">Next Call</th>
                    <th className="p-2 text-right font-bold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dailyReport.callLogs.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-5 text-center text-slate-400">
                        Is date par abhi koi call follow-up save nahi hua hai. Kisi bhi lead par <strong>Follow-up</strong> click karke response save karein!
                      </td>
                    </tr>
                  ) : (
                    dailyReport.callLogs.map(({ followup, client, staff }) => (
                      <tr key={followup.id} className="hover:bg-slate-50/70">
                        <td className="p-2 font-mono text-[10px] text-slate-600 whitespace-nowrap">{followup.followup_date}</td>
                        <td className="p-2 font-bold text-slate-800 whitespace-nowrap">{staff}</td>
                        <td className="p-2">
                          <div className="font-bold text-slate-800">{client ? formatTitleCase(client.customer_name) : '—'}</div>
                          {client?.mobile_number && (
                            <a href={`tel:${client.mobile_number}`} className="text-[10px] font-semibold text-emerald-700 hover:underline">
                              {client.mobile_number}
                            </a>
                          )}
                        </td>
                        <td className="p-2 font-mono font-bold text-slate-800 whitespace-nowrap">{client?.vehicle_number || '—'}</td>
                        <td className="p-2 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                            followup.response === 'Interested'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : followup.response === 'Call Later'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : followup.response === 'Switched Off' || followup.response === 'Not Reachable'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-slate-50 text-slate-700 border-slate-200'
                          }`}>
                            FU{followup.followup_number}: {followup.response}
                          </span>
                        </td>
                        <td className="p-2 text-slate-600 max-w-[220px] truncate" title={followup.remarks || ''}>
                          {followup.remarks || '—'}
                        </td>
                        <td className="p-2 font-mono text-[10px] text-blue-700 whitespace-nowrap">
                          {followup.next_followup_date || '—'}
                        </td>
                        <td className="p-2 text-right whitespace-nowrap">
                          {client && (
                            <button
                              type="button"
                              onClick={() => setActiveClient(client)}
                              className="px-2 py-0.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 font-bold text-[10px] cursor-pointer"
                            >
                              Update FU
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* WhatsApp Smart Renewal Reminder Queue (Anti-Ban 60d -> Expiry Day Cadence) */}
      {showWaPanel && (
        <div className="bg-white border border-green-200 rounded-2xl p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <MessageCircle className="w-4 h-4 text-emerald-600" />
                WhatsApp Renewal Reminders ({waReminders.length} Due within 60 Days)
              </h2>
              <p className="text-[11px] text-slate-500">
                Meta-safe escalating schedule: <strong>60d → 45d → 30d → 15d → 7d → 3d → 1d → Expiry Day</strong> (har 15 min nahi — taaki aapka WhatsApp number ban na ho!). Policy Done hote hi reminder auto-stop ho jata hai.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                Safe Mode: 1-Click Send (DRY-RUN)
              </span>
              <button
                type="button"
                onClick={() => setShowWaPanel(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                aria-label="Close reminders panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
            {[
              { k: 'ALL', label: `All Due (${waReminders.length})` },
              { k: 'URGENT', label: `Critical ≤3d (${waReminders.filter((r) => r.stage.key === 'URGENT').length})` },
              { k: '7D', label: `7d (${waReminders.filter((r) => r.stage.key === '7D').length})` },
              { k: '15D', label: `15d (${waReminders.filter((r) => r.stage.key === '15D').length})` },
              { k: '30D', label: `30d (${waReminders.filter((r) => r.stage.key === '30D').length})` },
              { k: '60D', label: `45–60d (${waReminders.filter((r) => r.stage.key === '60D').length})` },
              { k: 'EXPIRED', label: `Expired (${waReminders.filter((r) => r.stage.key === 'EXPIRED').length})` },
            ].map((chip) => (
              <button
                key={chip.k}
                type="button"
                onClick={() => setWaStageFilter(chip.k)}
                className={`px-2.5 py-1 rounded-full border transition ${
                  waStageFilter === chip.k
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          {filteredWaReminders.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center text-xs text-slate-500">
              Is stage me abhi koi pending renewal reminder nahi hai.
            </div>
          ) : (
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {filteredWaReminders.slice(0, 60).map((item) => {
                const waUrl = buildWaHref(item.client.mobile_number, item.message);
                return (
                  <div key={item.client.id} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50 text-[11px]">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-slate-900">{item.client.customer_name}</span>
                        <span className="font-mono text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-800">{item.client.vehicle_number}</span>
                        <span className={`px-1.5 py-0.2 rounded-full border text-[9px] font-bold ${item.stage.badgeCls}`}>{item.stage.label}</span>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                        {item.client.mobile_number} &bull; Expiry: <strong>{item.client.previous_expiry_date}</strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(item.message);
                          showCrmToast('WhatsApp message copied!', 'info');
                        }}
                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10px]"
                      >
                        Copy Msg
                      </button>
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-[10px]"
                      >
                        <MessageCircle className="w-3 h-3" /> Send WhatsApp
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Policies Issued & Profit Tracker Panel */}
      {showPoliciesPanel && (
        <div className="bg-white border border-emerald-200 rounded-2xl p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Policies Issued &amp; Profit Register ({policiesSummary.rows.length})
              </h2>
              <p className="text-[11px] text-slate-500">
                Bani hui saari policies, premium, customer discount, payout received/pending aur net profit ka exact record.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPoliciesPanel(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              aria-label="Close policies panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 5 Soft Pastel Profit KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-xs">
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
              <p className="text-[10px] font-bold uppercase text-slate-500">Policies Issued</p>
              <p className="text-lg font-black text-slate-900">{policiesSummary.rows.length}</p>
            </div>
            <div className="rounded-xl bg-sky-50/70 border border-sky-200/80 px-3 py-2">
              <p className="text-[10px] font-bold uppercase text-sky-700">Total Premium</p>
              <p className="text-lg font-black text-sky-900">{formatINR(policiesSummary.totals.premium)}</p>
            </div>
            <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 px-3 py-2">
              <p className="text-[10px] font-bold uppercase text-amber-700">Discount Given</p>
              <p className="text-lg font-black text-amber-900">{formatINR(policiesSummary.totals.discount)}</p>
            </div>
            <div className="rounded-xl bg-emerald-50 border border-emerald-300 px-3 py-2">
              <p className="text-[10px] font-bold uppercase text-emerald-700">Total Net Profit</p>
              <p className="text-lg font-black text-emerald-800">{formatINR(policiesSummary.totals.profit)}</p>
            </div>
            <div className="rounded-xl bg-indigo-50/70 border border-indigo-200/80 px-3 py-2">
              <p className="text-[10px] font-bold uppercase text-indigo-700">Payout Status</p>
              <p className="text-xs font-extrabold text-emerald-700">Rec: {formatINR(policiesSummary.totals.payoutRec)}</p>
              <p className="text-xs font-extrabold text-amber-700">Pend: {formatINR(policiesSummary.totals.payoutPend)}</p>
            </div>
          </div>

          {policiesSummary.rows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
              Abhi tak koi policy issued mark nahi hui hai. Kisi bhi customer card par <strong>Policy</strong> button dabakar details save karein — yaha turant profit &amp; payout record dikhega.
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-[11px] text-left whitespace-nowrap">
                <thead className="bg-slate-50 font-bold text-slate-600 uppercase border-b border-slate-200 text-[10px]">
                  <tr>
                    <th className="p-2.5">Customer</th>
                    <th className="p-2.5">Vehicle</th>
                    <th className="p-2.5">Insurer / Policy No.</th>
                    <th className="p-2.5">Account / Settlement</th>
                    <th className="p-2.5 text-right">Gross / Cost</th>
                    <th className="p-2.5 text-right">Discount</th>
                    <th className="p-2.5 text-right">Payout (Rec/Pend)</th>
                    <th className="p-2.5 text-right text-emerald-700">Our Profit</th>
                    <th className="p-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {policiesSummary.rows.map((r) => (
                    <tr key={r.client.id} className="hover:bg-slate-50/80">
                      <td className="p-2.5">
                        <p className="font-bold text-slate-900">{r.client.customer_name}</p>
                        <p className="text-[10px] text-slate-500">{r.client.mobile_number}</p>
                      </td>
                      <td className="p-2.5">
                        <p className="font-mono font-bold text-slate-800">{r.client.vehicle_number}</p>
                        <p className="text-[10px] text-slate-500">{classifyVehicleCategory(r.client)}</p>
                      </td>
                      <td className="p-2.5">
                        <p className="font-semibold text-slate-800">{r.policyCompany}</p>
                        <p className="font-mono text-[10px] text-slate-500">{r.policyNumber}</p>
                      </td>
                      <td className="p-2.5 text-[10px]">
                        <p className="font-bold text-indigo-800">{r.payoutAccount} <span className="text-[9px] px-1 rounded bg-slate-100 text-slate-600">{r.payoutBasis}</span></p>
                        <p className="text-slate-500">
                          {r.payoutReceivedDate ? `Rec: ${r.payoutReceivedDate}` : r.payoutExpectedDate ? `Exp: ${r.payoutExpectedDate}` : r.payoutStatus}
                        </p>
                        {r.payoutUtr && <p className="font-mono text-[9px] text-slate-400">UTR: {r.payoutUtr}</p>}
                      </td>
                      <td className="p-2.5 text-right">
                        <p className="font-bold text-slate-900">{formatINR(r.premium)}</p>
                        <p className="text-[10px] text-slate-500">Cost: {formatINR(r.policyCost)}</p>
                      </td>
                      <td className="p-2.5 text-right font-semibold text-amber-700">{formatINR(r.discount)}</td>
                      <td className="p-2.5 text-right">
                        <div className="font-bold text-emerald-700">Rec: {formatINR(r.payoutRec)}</div>
                        <div className="text-[10px] font-semibold text-amber-700">Pend: {formatINR(r.payoutPend)}</div>
                      </td>
                      <td className="p-2.5 text-right font-black text-emerald-700">{formatINR(r.profit)}</td>
                      <td className="p-2.5 text-right space-x-1">
                        <a
                          href={buildWaHref(
                            r.client.mobile_number,
                            buildPolicyIssuedWaMessage({
                              customerName: r.client.customer_name,
                              vehicleNumber: r.client.vehicle_number,
                              policyCompany: r.policyCompany,
                              policyNumber: r.policyNumber,
                              expiryDate: r.expiryDate,
                              policyUrl: r.policyUrl,
                            })
                          )}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-green-50 hover:bg-green-100 text-green-800 border border-green-200 font-bold text-[10px]"
                          title="Send Thank You + New Policy PDF on WhatsApp"
                        >
                          <MessageCircle className="w-3 h-3" /> Thanks WA
                        </a>
                        {r.policyUrl && (
                          <a
                            href={r.policyUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 font-bold text-[10px]"
                          >
                            <ExternalLink className="w-3 h-3" /> PDF
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => openPolicyModal(r.client)}
                          className="px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold text-[10px]"
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-extrabold text-slate-900">
                  <tr>
                    <td colSpan={4} className="p-2.5 text-right uppercase text-[10px] text-slate-500">Totals ({policiesSummary.rows.length} Policies)</td>
                    <td className="p-2.5 text-right">{formatINR(policiesSummary.totals.premium)}</td>
                    <td className="p-2.5 text-right text-amber-700">{formatINR(policiesSummary.totals.discount)}</td>
                    <td className="p-2.5 text-right">
                      <span className="text-emerald-700">{formatINR(policiesSummary.totals.payoutRec)}</span> / <span className="text-amber-700">{formatINR(policiesSummary.totals.payoutPend)}</span>
                    </td>
                    <td className="p-2.5 text-right text-emerald-700 text-xs">{formatINR(policiesSummary.totals.profit)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Interactive Compact KPI Status Filter Widgets */}
      <div className="grid grid-cols-4 lg:grid-cols-8 gap-1.5">
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`text-left rounded-xl border px-2.5 py-1.5 transition cursor-pointer ${
            statusFilter === 'ALL'
              ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
              : 'border-slate-200 bg-white hover:border-slate-400 text-slate-900'
          }`}
        >
          <p className={`text-[9px] font-bold uppercase truncate ${statusFilter === 'ALL' ? 'text-slate-300' : 'text-slate-500'}`}>All Leads</p>
          <p className="text-base font-black leading-tight">{clients.length}</p>
        </button>
        {Object.entries(counts).map(([label, count]) => {
          const isActive = statusFilter === label;
          const activeClass =
            label === 'Policy Done'
              ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
              : label === 'Quote Sent'
                ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                : label === 'Payment Pending'
                  ? 'border-amber-500 bg-amber-500 text-white shadow-sm'
                  : label === 'Interested'
                    ? 'border-sky-600 bg-sky-600 text-white shadow-sm'
                    : label === 'Expiring Soon'
                      ? 'border-rose-600 bg-rose-600 text-white shadow-sm'
                      : 'border-slate-700 bg-slate-700 text-white shadow-sm';
          return (
            <button
              key={label}
              type="button"
              onClick={() => { setStatusFilter(isActive ? 'ALL' : label); if (!isActive) setExpiryQueueTab('ALL'); }}
              className={`text-left rounded-xl border px-2.5 py-1.5 transition cursor-pointer ${
                isActive ? activeClass : 'border-slate-200 bg-white hover:bg-slate-50 hover:border-blue-300 text-slate-900'
              }`}
              title={`Filter by ${label}`}
            >
              <p className={`text-[9px] font-bold uppercase truncate ${isActive ? 'text-white/90' : 'text-slate-500'}`}>{label}</p>
              <div className="flex items-end justify-between">
                <p className="text-base font-black leading-tight">{count}</p>
                {isActive && <span className="text-[8px] font-bold uppercase bg-white/20 px-1 rounded">On</span>}
              </div>
            </button>
          );
        })}
      </div>

      {/* Add / Edit Client Form (Full Details + Optional First Quote) */}
      {showAdd && (
        <form onSubmit={handleSaveClient} className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 text-xs shadow-md">
          <div className="flex justify-between items-center border-b border-slate-200 pb-3">
            <div>
              <h3 className="font-extrabold text-slate-900 text-base">
                {form.id ? 'Edit Insurance Record' : 'New Insurance Lead & First Quote'}
              </h3>
              <p className="text-[11px] text-slate-500">
                Customer, vehicle, calling team, previous policy aur optional first quote — sab ek hi jagah save karein.
              </p>
            </div>
            <button type="button" onClick={() => { setShowAdd(false); setAddWithQuote(false); }} className="p-2 rounded-xl hover:bg-slate-100 text-slate-500">
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Section 1: Customer & Calling Team */}
          <div className="space-y-3">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-blue-700">1. Customer &amp; Calling Team</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              <label className="space-y-1">
                <span className="font-bold">Customer Name *</span>
                <input
                  required
                  value={form.customer_name}
                  onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                  onBlur={(e) => setForm({ ...form, customer_name: formatTitleCase(e.target.value) })}
                  placeholder="Full name / Company"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">Mobile Number *</span>
                <input
                  required
                  value={form.mobile_number}
                  onChange={(e) => setForm({ ...form, mobile_number: formatIndianPhone(e.target.value) })}
                  placeholder="10-digit mobile"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-blue-800">Assigned Caller (Calling Team) *</span>
                <select
                  required
                  value={form.assigned_staff_name}
                  onChange={(e) => {
                    const v = e.target.value;
                    setForm({ ...form, assigned_staff_name: v });
                    if (!addWithQuote) setLeadQuoteForm((q) => ({ ...q, handled_by: v }));
                  }}
                  className="w-full rounded-xl border border-blue-300 bg-blue-50/30 px-3 py-2 font-semibold"
                >
                  <option value="">Select Caller...</option>
                  {Array.from(new Set([...(teamOptions || []), ...(form.assigned_staff_name ? [form.assigned_staff_name] : [])])).map((member) => (
                    <option key={member} value={member}>{member}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold">Lead Status</span>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2">
                  {INSURANCE_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold">Reference Name</span>
                <input
                  value={form.reference_name}
                  onChange={(e) => setForm({ ...form, reference_name: e.target.value })}
                  onBlur={(e) => setForm({ ...form, reference_name: formatTitleCase(e.target.value) })}
                  placeholder="Optional"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">Reference Number</span>
                <input
                  value={form.reference_number}
                  onChange={(e) => setForm({ ...form, reference_number: formatIndianPhone(e.target.value) })}
                  placeholder="Optional"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-bold">Remarks / Notes</span>
                <input value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} placeholder="Lead source, urgency, customer requirement..." className="w-full rounded-xl border border-slate-300 px-3 py-2" />
              </label>
            </div>
          </div>

          {/* Section 2: Vehicle & Previous Policy */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">2. Vehicle &amp; Previous Policy Details</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              <label className="space-y-1">
                <span className="font-bold">Vehicle Number * (Auto UPPER)</span>
                <input required value={form.vehicle_number} onChange={(e) => setForm({ ...form, vehicle_number: formatVehicleNumber(e.target.value) })} placeholder="HR-38-AL-7541" className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono font-bold uppercase" />
              </label>
              <label className="space-y-1">
                <span className="font-bold">Vehicle Type</span>
                <select
                  value={form.vehicle_type}
                  onChange={(e) => {
                    const vt = e.target.value;
                    const firstBrand = Object.keys(INSURANCE_BRAND_MODEL_MAP[vt] || { Other: ['Other'] })[0];
                    const firstModel = (INSURANCE_BRAND_MODEL_MAP[vt]?.[firstBrand] || ['Other'])[0];
                    const vOpts = getVariantOptions(vt, firstBrand, firstModel);
                    const autoVariant = vOpts[0] || '';
                    const autoFuel = inferFuelFromText(`${vt} ${autoVariant}`, form.fuel_type || 'CNG');
                    setForm({ ...form, vehicle_type: vt, brand: firstBrand, model: firstModel, variant: autoVariant, fuel_type: autoFuel });
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                >
                  {INSURANCE_VEHICLE_TYPES.map((vt) => <option key={vt} value={vt}>{vt}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold">Brand</span>
                <select
                  value={form.brand}
                  onChange={(e) => {
                    const b = e.target.value;
                    const m = (brandMap[b] || ['Other'])[0];
                    const vOpts = getVariantOptions(form.vehicle_type, b, m);
                    const autoVariant = vOpts[0] || '';
                    const autoFuel = inferFuelFromText(`${form.vehicle_type} ${autoVariant}`, form.fuel_type || 'CNG');
                    setForm({ ...form, brand: b, model: m, variant: autoVariant, fuel_type: autoFuel });
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                >
                  {brands.map((b) => <option key={b} value={b}>{b}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold">Model</span>
                <select
                  value={form.model}
                  onChange={(e) => {
                    const m = e.target.value;
                    const vOpts = getVariantOptions(form.vehicle_type, form.brand, m);
                    const autoVariant = vOpts[0] || '';
                    const autoFuel = inferFuelFromText(`${form.vehicle_type} ${autoVariant}`, form.fuel_type || 'CNG');
                    setForm({ ...form, model: m, variant: autoVariant, fuel_type: autoFuel });
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                >
                  {models.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold">Variant</span>
                <input
                  list="insurance-variant-suggestions"
                  value={form.variant}
                  onChange={(e) => {
                    const val = e.target.value;
                    const autoFuel = inferFuelFromText(val, form.fuel_type);
                    setForm({ ...form, variant: val, fuel_type: autoFuel });
                  }}
                  placeholder={variantOptions[0] ? `e.g. ${variantOptions[0]}` : 'e.g. Tour S CNG, VXI, ZXI'}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
                <datalist id="insurance-variant-suggestions">
                  {variantOptions.map((vo) => <option key={vo} value={vo} />)}
                </datalist>
              </label>
              <label className="space-y-1">
                <span className="font-bold">Fuel Type</span>
                <select value={form.fuel_type} onChange={(e) => setForm({ ...form, fuel_type: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2">
                  <option value="CNG">CNG</option>
                  <option value="Petrol">Petrol</option>
                  <option value="Diesel">Diesel</option>
                  <option value="EV">EV</option>
                  <option value="Petrol + CNG">Petrol + CNG</option>
                  <option value="Hybrid">Hybrid</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold">Registration Date</span>
                <ModernDatePicker value={form.registration_date} onChange={(val) => setForm({ ...form, registration_date: val })} placeholder="Registration Date" />
              </label>
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-rose-700">Previous Expiry Date</span>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-rose-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={/\[Already Expired\]/i.test(String(form.remarks || ''))}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        const cleanedRemarks = String(form.remarks || '').replace(/\s*\[Already Expired\]\s*/gi, ' ').trim();
                        setForm({
                          ...form,
                          previous_expiry_date: checked ? '' : form.previous_expiry_date,
                          remarks: checked ? (cleanedRemarks ? `${cleanedRemarks} [Already Expired]` : '[Already Expired]') : cleanedRemarks,
                        });
                      }}
                      className="h-3.5 w-3.5 rounded border-rose-400 accent-rose-600"
                    />
                    Already Expired
                  </label>
                </div>
                {/\[Already Expired\]/i.test(String(form.remarks || '')) ? (
                  <div className="w-full rounded-xl border border-rose-300 bg-rose-100/70 px-3 py-2 text-xs font-bold text-rose-800">
                    Marked as Already Expired (Break-in / Inspection required)
                  </div>
                ) : (
                  <ModernDatePicker value={form.previous_expiry_date} onChange={(val) => setForm({ ...form, previous_expiry_date: val })} placeholder="Previous Expiry Date" />
                )}
              </div>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-bold">Last Policy Company</span>
                <input
                  list="crm-indian-insurers"
                  value={form.last_policy_company}
                  onChange={(e) => setForm({ ...form, last_policy_company: e.target.value })}
                  placeholder="Type to search Indian insurers..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-bold">Last Claim Status</span>
                <select value={form.last_claim_status} onChange={(e) => setForm({ ...form, last_claim_status: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2">
                  <option value="No Claim">No Claim</option>
                  <option value="Claim Taken">Claim Taken</option>
                  <option value="Unknown">Unknown</option>
                </select>
              </label>
            </div>
            <div className="flex flex-wrap gap-4 pt-1">
              <label className="inline-flex items-center gap-1.5 font-semibold"><input type="checkbox" checked={form.rc_collected} onChange={(e) => setForm({ ...form, rc_collected: e.target.checked })} /> RC Collected</label>
              <label className="inline-flex items-center gap-1.5 font-semibold"><input type="checkbox" checked={form.last_policy_collected} onChange={(e) => setForm({ ...form, last_policy_collected: e.target.checked })} /> Last Policy Collected</label>
              <label className="inline-flex items-center gap-1.5 font-semibold"><input type="checkbox" checked={form.documents_collected} onChange={(e) => setForm({ ...form, documents_collected: e.target.checked })} /> All Docs Collected</label>
            </div>
            {!form.id && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
                <DocumentUploadBox
                  label="RC Copy — Front"
                  category="insurance-rc-front"
                  maxSizeMb={5}
                  initialUrl={leadDocs.rc_url}
                  onUploadComplete={(r) => setLeadDocs((p) => ({ ...p, rc_url: r?.url || r?.signedUrl || '' }))}
                />
                <DocumentUploadBox
                  label="RC Copy — Back"
                  category="insurance-rc-back"
                  maxSizeMb={5}
                  initialUrl={leadDocs.rc_back_url}
                  onUploadComplete={(r) => setLeadDocs((p) => ({ ...p, rc_back_url: r?.url || r?.signedUrl || '' }))}
                />
                <DocumentUploadBox
                  label="Old / Previous Insurance Policy"
                  category="insurance-prev-policy"
                  maxSizeMb={5}
                  initialUrl={leadDocs.prev_policy_url}
                  onUploadComplete={(r) => setLeadDocs((p) => ({ ...p, prev_policy_url: r?.url || r?.signedUrl || '' }))}
                />
              </div>
            )}
          </div>

          {/* Section 3 (New Leads Only): Optional First Quote Right Inside Same Form */}
          {!form.id && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/30 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 cursor-pointer font-extrabold text-emerald-900 text-xs">
                  <input
                    type="checkbox"
                    checked={addWithQuote}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setAddWithQuote(checked);
                      if (checked) {
                        setLeadQuoteForm((q) => ({ ...q, handled_by: form.assigned_staff_name || staffName }));
                      }
                    }}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  3. Also Save First Quote Now (Same Format: Provider, OD/TP/Net, Discount &amp; Payout)
                </label>
                {addWithQuote && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                    Auto-sets status to Quote Sent
                  </span>
                )}
              </div>

              {addWithQuote && (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">Provider / Broker / RM Name</span>
                      <input
                        list="crm-broker-names"
                        value={leadQuoteForm.provider_name}
                        onChange={(e) => {
                          const val = e.target.value;
                          const knownPhone = brokerOptions.phoneMap.get(val.trim().toLowerCase());
                          setLeadQuoteForm((q) => ({
                            ...q,
                            provider_name: val,
                            provider_phone: knownPhone && !q.provider_phone ? knownPhone : q.provider_phone,
                          }));
                        }}
                        placeholder="Search broker / RM name"
                        className="w-full rounded-xl border border-emerald-300 bg-white px-2.5 py-2"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">Broker / RM Contact No.</span>
                      <input value={leadQuoteForm.provider_phone} onChange={(e) => setLeadQuoteForm({ ...leadQuoteForm, provider_phone: formatIndianPhone(e.target.value) })} placeholder="10-digit mobile" className="w-full rounded-xl border border-emerald-300 bg-white px-2.5 py-2 font-mono" />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">Platform</span>
                      <select value={leadQuoteForm.platform_name} onChange={(e) => setLeadQuoteForm({ ...leadQuoteForm, platform_name: e.target.value })} className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2">
                        {INSURANCE_PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-900">Insurer Company *</span>
                      <input
                        required={addWithQuote}
                        list="crm-indian-insurers"
                        value={leadQuoteForm.insurer_company}
                        onChange={(e) => setLeadQuoteForm({ ...leadQuoteForm, insurer_company: e.target.value })}
                        placeholder="Type letter to search insurer..."
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">Policy Type</span>
                      <select value={leadQuoteForm.policy_type} onChange={(e) => setLeadQuoteForm({ ...leadQuoteForm, policy_type: e.target.value })} className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2">
                        {QUOTE_POLICY_TYPES.map((pt) => <option key={pt} value={pt}>{pt}</option>)}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">OD Premium (₹)</span>
                      <input
                        type="number"
                        value={leadQuoteForm.od_amount}
                        onChange={(e) => {
                          const od = Number(e.target.value) || 0;
                          const net = od + leadQuoteForm.tp_amount + leadQuoteForm.addon_amount;
                          const gst = Math.round(net * 0.18);
                          const payout = leadQuoteForm.payout_pct > 0 ? Math.round((od * leadQuoteForm.payout_pct) / 100) : leadQuoteForm.expected_payout;
                          setLeadQuoteForm({ ...leadQuoteForm, od_amount: od, net_amount: net, gst_amount: gst, total_premium: net + gst, expected_payout: payout, our_margin: payout - leadQuoteForm.customer_discount });
                        }}
                        className="w-full rounded-xl border border-blue-300 bg-white px-2.5 py-2"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">TP Premium (₹)</span>
                      <input
                        type="number"
                        value={leadQuoteForm.tp_amount}
                        onChange={(e) => {
                          const tp = Number(e.target.value) || 0;
                          const net = leadQuoteForm.od_amount + tp + leadQuoteForm.addon_amount;
                          const gst = Math.round(net * 0.18);
                          setLeadQuoteForm({ ...leadQuoteForm, tp_amount: tp, net_amount: net, gst_amount: gst, total_premium: net + gst });
                        }}
                        className="w-full rounded-xl border border-blue-300 bg-white px-2.5 py-2"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">Add-on Premium (₹)</span>
                      <input
                        type="number"
                        value={leadQuoteForm.addon_amount}
                        onChange={(e) => {
                          const addon = Number(e.target.value) || 0;
                          const net = leadQuoteForm.od_amount + leadQuoteForm.tp_amount + addon;
                          const gst = Math.round(net * 0.18);
                          setLeadQuoteForm({ ...leadQuoteForm, addon_amount: addon, net_amount: net, gst_amount: gst, total_premium: net + gst });
                        }}
                        className="w-full rounded-xl border border-blue-300 bg-white px-2.5 py-2"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">Net Premium (₹)</span>
                      <input
                        type="number"
                        value={leadQuoteForm.net_amount}
                        onChange={(e) => {
                          const net = Number(e.target.value) || 0;
                          const gst = Math.round(net * 0.18);
                          setLeadQuoteForm({ ...leadQuoteForm, net_amount: net, gst_amount: gst, total_premium: net + gst });
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">GST (₹)</span>
                      <input
                        type="number"
                        value={leadQuoteForm.gst_amount}
                        onChange={(e) => {
                          const gst = Number(e.target.value) || 0;
                          setLeadQuoteForm({ ...leadQuoteForm, gst_amount: gst, total_premium: leadQuoteForm.net_amount + gst });
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-900">Total Premium (₹)</span>
                      <input type="number" value={leadQuoteForm.total_premium} onChange={(e) => setLeadQuoteForm({ ...leadQuoteForm, total_premium: Number(e.target.value) || 0 })} className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-bold" />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-amber-800">Customer Discount (₹)</span>
                      <input
                        type="number"
                        value={leadQuoteForm.customer_discount}
                        onChange={(e) => {
                          const disc = Number(e.target.value) || 0;
                          setLeadQuoteForm({ ...leadQuoteForm, customer_discount: disc, our_margin: leadQuoteForm.expected_payout - disc });
                        }}
                        className="w-full rounded-xl border border-amber-300 bg-amber-50/40 px-2.5 py-2 font-bold"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="font-bold text-emerald-800">Payout (%)</span>
                      <input
                        type="number"
                        step="0.5"
                        value={leadQuoteForm.payout_pct}
                        onChange={(e) => {
                          const pct = Number(e.target.value) || 0;
                          const base = leadQuoteForm.od_amount > 0 ? leadQuoteForm.od_amount : leadQuoteForm.net_amount > 0 ? leadQuoteForm.net_amount : leadQuoteForm.total_premium;
                          const payout = Math.round((base * pct) / 100);
                          setLeadQuoteForm({ ...leadQuoteForm, payout_pct: pct, expected_payout: payout, our_margin: payout - leadQuoteForm.customer_discount });
                        }}
                        className="w-full rounded-xl border border-emerald-300 bg-white px-2.5 py-2"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-emerald-800">Expected Payout (₹)</span>
                      <input
                        type="number"
                        value={leadQuoteForm.expected_payout}
                        onChange={(e) => {
                          const payout = Number(e.target.value) || 0;
                          setLeadQuoteForm({ ...leadQuoteForm, expected_payout: payout, our_margin: payout - leadQuoteForm.customer_discount });
                        }}
                        className="w-full rounded-xl border border-emerald-300 bg-white px-2.5 py-2 font-bold"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-indigo-800">Our Net Margin (₹)</span>
                      <input type="number" value={leadQuoteForm.our_margin} onChange={(e) => setLeadQuoteForm({ ...leadQuoteForm, our_margin: Number(e.target.value) || 0 })} className="w-full rounded-xl border border-indigo-300 bg-indigo-50/40 px-2.5 py-2 font-bold" />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">IDV (₹) / NCB (%)</span>
                      <div className="flex gap-1.5">
                        <input type="number" placeholder="IDV" value={leadQuoteForm.idv_value} onChange={(e) => setLeadQuoteForm({ ...leadQuoteForm, idv_value: Number(e.target.value) || 0 })} className="w-2/3 rounded-xl border border-slate-300 bg-white px-2 py-2" />
                        <input type="number" placeholder="NCB" value={leadQuoteForm.ncb_pct} onChange={(e) => setLeadQuoteForm({ ...leadQuoteForm, ncb_pct: Number(e.target.value) || 0 })} className="w-1/3 rounded-xl border border-slate-300 bg-white px-2 py-2" />
                      </div>
                    </label>

                    <label className="space-y-1 sm:col-span-2">
                      <span className="font-bold text-slate-700">Payout Condition / Eligibility</span>
                      <input value={leadQuoteForm.payout_condition} onChange={(e) => setLeadQuoteForm({ ...leadQuoteForm, payout_condition: e.target.value })} placeholder="e.g. OD payout only, min 20% NCB" className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2" />
                    </label>
                    <label className="space-y-1 sm:col-span-2">
                      <span className="font-bold text-slate-700">Notes / Remarks</span>
                      <input value={leadQuoteForm.user_notes} onChange={(e) => setLeadQuoteForm({ ...leadQuoteForm, user_notes: e.target.value })} placeholder="Coverage / negotiation remarks..." className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2" />
                    </label>
                    <div className="sm:col-span-2 md:col-span-4">
                      <AdminFileDropzone
                        title="Quotation File (Optional, max 5MB)"
                        accept="application/pdf,image/jpeg,image/png,image/webp"
                        formats={['PDF', 'JPG', 'PNG', 'WEBP']}
                        compact
                        subtitle="Customer ko bheji gayi quotation PDF ya screenshot upload karein"
                        uploadedUrl={leadQuoteForm.document_url || undefined}
                        fileName={leadQuoteForm.document_url ? 'Quotation File Uploaded' : undefined}
                        uploading={uploadingQuoteDoc}
                        disabled={uploadingQuoteDoc}
                        onFilesSelected={(files) => {
                          const f = files[0];
                          if (f) void handleUploadQuoteDoc(f, 'lead');
                        }}
                        onRemove={() => setLeadQuoteForm((q) => ({ ...q, document_url: '' }))}
                      />
                    </div>
                  </div>

                  {/* Live Deal Summary Strip (Soft Pastel) */}
                  <div className="flex flex-wrap items-center gap-4 rounded-xl bg-slate-100 border border-slate-200 text-slate-800 px-4 py-2.5 text-[11px]">
                    <span>Customer Final: <strong className="text-sky-700">{formatINR(Math.max(0, leadQuoteForm.total_premium - leadQuoteForm.customer_discount))}</strong></span>
                    <span>Discount: <strong className="text-amber-700">{formatINR(leadQuoteForm.customer_discount)}</strong></span>
                    <span>Payout: <strong className="text-emerald-700">{formatINR(leadQuoteForm.expected_payout)}</strong></span>
                    <span>Net Profit: <strong className="text-indigo-700">{formatINR(leadQuoteForm.our_margin)}</strong></span>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => { setShowAdd(false); setAddWithQuote(false); }} className="px-4 py-2 rounded-xl border border-slate-300 bg-white font-bold">Cancel</button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-emerald-500 hover:opacity-95 text-white font-extrabold shadow-sm">
              {form.id ? 'Update Insurance Record' : addWithQuote ? 'Save Lead & First Quote' : 'Save Insurance Record'}
            </button>
          </div>
        </form>
      )}

      {/* Expiry Work Queue Switcher (Daily Working Separation) */}
      <div className="bg-white border border-slate-200 rounded-xl p-1.5 shadow-xs flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => { setExpiryQueueTab('UPCOMING'); setExpiryWindowFilter('ALL'); }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-extrabold border transition cursor-pointer ${
              expiryQueueTab === 'UPCOMING'
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                : 'bg-emerald-50/70 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-emerald-300 ring-1 ring-emerald-500/40" />
            Active / Upcoming Expiry
            <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black ${
              expiryQueueTab === 'UPCOMING' ? 'bg-white/25 text-white' : 'bg-white text-emerald-700'
            }`}>
              {queueCounts.upcoming}
            </span>
          </button>

          <button
            type="button"
            onClick={() => { setExpiryQueueTab('CALLBACK'); setExpiryWindowFilter('ALL'); }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-extrabold border transition cursor-pointer ${
              expiryQueueTab === 'CALLBACK'
                ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                : 'bg-violet-50/70 text-violet-800 border-violet-200 hover:bg-violet-100'
            }`}
            title="Customers whose promised Call Back / Next Follow-up date is today or overdue"
          >
            <span className="h-2 w-2 rounded-full bg-violet-300 ring-1 ring-violet-500/40" />
            Call Back Due
            <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black ${
              expiryQueueTab === 'CALLBACK' ? 'bg-white/25 text-white' : 'bg-white text-violet-700'
            }`}>
              {queueCounts.callback}
            </span>
          </button>

          <button
            type="button"
            onClick={() => { setExpiryQueueTab('EXPIRED'); setExpiryWindowFilter('ALL'); }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-extrabold border transition cursor-pointer ${
              expiryQueueTab === 'EXPIRED'
                ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                : 'bg-amber-50/70 text-amber-800 border-amber-200 hover:bg-amber-100'
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-amber-300 ring-1 ring-amber-500/40" />
            Expired — Call &amp; Update
            <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black ${
              expiryQueueTab === 'EXPIRED' ? 'bg-white/25 text-white' : 'bg-white text-amber-700'
            }`}>
              {queueCounts.expired}
            </span>
          </button>

          <button
            type="button"
            onClick={() => { setExpiryQueueTab('MISSING'); setExpiryWindowFilter('ALL'); }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-extrabold border transition cursor-pointer ${
              expiryQueueTab === 'MISSING'
                ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                : 'bg-sky-50/70 text-sky-800 border-sky-200 hover:bg-sky-100'
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-sky-300 ring-1 ring-sky-500/40" />
            Missing Expiry — Verify
            <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black ${
              expiryQueueTab === 'MISSING' ? 'bg-white/25 text-white' : 'bg-white text-sky-700'
            }`}>
              {queueCounts.missing}
            </span>
          </button>

          <button
            type="button"
            onClick={() => { setExpiryQueueTab('ALL'); setExpiryWindowFilter('ALL'); }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold border transition cursor-pointer ${
              expiryQueueTab === 'ALL'
                ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            All Data
            <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black ${
              expiryQueueTab === 'ALL' ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
            }`}>
              {queueCounts.all}
            </span>
          </button>
        </div>
        <span className="text-[10px] font-semibold text-slate-500 px-1.5">
          {expiryQueueTab === 'UPCOMING'
            ? 'Today → Next expiry series (daily work queue)'
            : expiryQueueTab === 'EXPIRED'
            ? 'Already lapsed — call customer & update new expiry date'
            : expiryQueueTab === 'MISSING'
            ? 'Blank expiry — use inline date box to save quickly'
            : 'Showing all records (Upcoming → Expired → Missing)'}
        </span>
      </div>

      {/* Vehicle Category Section Tabs (Compact Series Bar) */}
      <div className="bg-white border border-slate-200 rounded-xl p-1.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setVehicleCategoryFilter('ALL')}
            className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-extrabold border transition cursor-pointer ${
              vehicleCategoryFilter === 'ALL'
                ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            All Vehicles
            <span className={`px-1 rounded-full text-[9px] ${
              vehicleCategoryFilter === 'ALL' ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
            }`}>
              {queueScopedClients.length}
            </span>
          </button>
          {VEHICLE_CATEGORIES.map((cat) => {
            const cnt = categoryCounts[cat.key] || 0;
            const active = vehicleCategoryFilter === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setVehicleCategoryFilter(active ? 'ALL' : cat.key)}
                className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-extrabold border transition cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-blue-50 hover:border-blue-300'
                }`}
              >
                <span>{cat.emoji}</span>
                <span>{cat.short}</span>
                <span className={`px-1 rounded-full text-[9px] ${
                  active ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-700'
                }`}>
                  {cnt}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact Search & Calling Team Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-xs flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer, mobile, vehicle..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-2.5 py-1 text-[11px] focus:bg-white focus:border-blue-400 focus:outline-none"
          />
        </div>
        <select
          value={expiryWindowFilter}
          onChange={(e) => {
            const val = e.target.value;
            setExpiryWindowFilter(val);
            if (val === 'EXPIRED') setExpiryQueueTab('EXPIRED');
            else if (val === 'MISSING') setExpiryQueueTab('MISSING');
            else if (val === 'TODAY' || val === 'NEXT_7' || val === 'NEXT_30') setExpiryQueueTab('UPCOMING');
          }}
          className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 cursor-pointer focus:bg-white focus:border-blue-400 focus:outline-none"
          title="Quick filter by expiry window"
        >
          <option value="ALL">All Expiry Dates</option>
          <option value="TODAY">Expiring Today</option>
          <option value="NEXT_7">Next 7 Days</option>
          <option value="NEXT_30">Next 30 Days</option>
          <option value="EXPIRED">Already Expired</option>
          <option value="MISSING">No Expiry Set (Missing)</option>
        </select>
        <div className="flex flex-wrap items-center gap-1 text-[10px]">
          <span className="inline-flex items-center gap-1 font-extrabold uppercase text-slate-500 mr-0.5">
            <UserCheck className="w-3 h-3 text-blue-600" /> Team:
          </span>
          <button
            type="button"
            onClick={() => {
              setTeamFilter('ALL');
              setExpiryQueueTab('ALL');
              setExpiryWindowFilter('ALL');
            }}
            className={`px-2 py-0.5 rounded-full font-bold border transition ${
              teamFilter === 'ALL' ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            All ({clients.length})
          </button>
          {teamCounts.entries.map(([name, cnt]) => (
            <button
              key={name}
              type="button"
              onClick={() => {
                const next = teamFilter === name ? 'ALL' : name;
                setTeamFilter(next);
                if (next !== 'ALL') {
                  // Show ALL details assigned to this team member across ALL expiry states
                  setExpiryQueueTab('ALL');
                  setExpiryWindowFilter('ALL');
                }
              }}
              className={`px-2 py-0.5 rounded-full font-bold border transition ${
                teamFilter === name ? 'bg-blue-600 text-white border-blue-600' : 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
              }`}
            >
              {name} ({cnt})
            </button>
          ))}
          {teamCounts.unassigned > 0 && (
            <button
              type="button"
              onClick={() => {
                const next = teamFilter === 'UNASSIGNED' ? 'ALL' : 'UNASSIGNED';
                setTeamFilter(next);
                if (next !== 'ALL') {
                  setExpiryQueueTab('ALL');
                  setExpiryWindowFilter('ALL');
                }
              }}
              className={`px-2 py-0.5 rounded-full font-bold border transition ${
                teamFilter === 'UNASSIGNED' ? 'bg-amber-600 text-white border-amber-600' : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
              }`}
            >
              Unassigned ({teamCounts.unassigned})
            </button>
          )}
          <span className={`px-2 py-0.5 rounded-full border font-bold ml-1 ${
            expiryQueueTab === 'UPCOMING'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : expiryQueueTab === 'EXPIRED'
              ? 'bg-amber-50 text-amber-800 border-amber-200'
              : expiryQueueTab === 'MISSING'
              ? 'bg-sky-50 text-sky-700 border-sky-200'
              : 'bg-slate-50 text-slate-700 border-slate-200'
          }`}>
            {expiryQueueTab === 'UPCOMING'
              ? 'Upcoming Series'
              : expiryQueueTab === 'EXPIRED'
              ? 'Newest Lapsed First'
              : expiryQueueTab === 'MISSING'
              ? 'Needs Date Entry'
              : 'Upcoming First'}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-bold">
            {filtered.length}/{queueScopedClients.length}
          </span>
        </div>
      </div>

      {/* Expert Insurance Desk Quick-Filter Bar */}
      <div className="flex flex-wrap items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2.5 py-2 shadow-xs text-[11px]">
        <span className="font-extrabold text-slate-500 uppercase tracking-wide mr-1 text-[10px]">Desk Filters:</span>
        {([
          { id: 'ALL', label: 'All' },
          { id: 'NO_QUOTE', label: 'Needs Quote' },
          { id: 'HAS_QUOTE', label: 'Quoted' },
          { id: 'DOCS_READY', label: 'Docs Ready (RC+Policy)' },
          { id: 'DOCS_PENDING', label: 'Docs Pending' },
          { id: 'WA_SENT', label: 'WA Sent / Follow-up' },
        ] as const).map((chip) => {
          const active = deskQuickFilter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => { setDeskQuickFilter(chip.id); setCurrentPage(1); }}
              className={`px-2.5 py-1 rounded-lg border font-bold transition cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50 hover:border-blue-300'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Modern Compact Insurance Card-List */}
      <div className="space-y-1.5">
        {filtered.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center shadow-xs">
            <div className="flex flex-col items-center gap-2">
              <div className="h-12 w-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <p className="font-extrabold text-sm text-slate-800">No insurance records found</p>
              <p className="text-xs text-slate-400">Add a new lead or import Excel/CSV to get started.</p>
            </div>
          </div>
        ) : (
          visibleClients.map((c) => {
            const exp = computeExpiryAlertStatus(c.previous_expiry_date);
            const cFu = followupsByClient.get(c.id) || [];
            const cQt = quotesByClient.get(c.id) || [];
            const isExpanded = expandedClientId === c.id;
            const parsedQuotes = cQt.map((q) => ({ q, m: parseQuoteMeta(q.notes, c.assigned_staff_name || '') }));
            const latestHandler = parsedQuotes.find((x) => x.m.handled_by)?.m.handled_by || c.assigned_staff_name || '';
            const bestQuote = parsedQuotes.length > 0
              ? parsedQuotes.reduce((acc, cur) => ((cur.q.total_premium > 0 && cur.q.total_premium < acc.q.total_premium) || acc.q.total_premium <= 0 ? cur : acc), parsedQuotes[0])
              : null;
            const totalMaxPayout = parsedQuotes.reduce((max, cur) => Math.max(max, cur.m.expected_payout || 0), 0);
            const totalMaxDiscount = parsedQuotes.reduce((max, cur) => Math.max(max, Number(cur.q.customer_discount) || 0), 0);

            const statusBadge =
              c.status === 'Policy Done'
                ? 'bg-emerald-50/80 text-emerald-700 border-emerald-200/80'
                : c.status === 'Quote Sent'
                  ? 'bg-indigo-50/80 text-indigo-700 border-indigo-200/80'
                  : c.status === 'Payment Pending'
                    ? 'bg-amber-50/80 text-amber-700 border-amber-200/80'
                    : c.status === 'Interested'
                      ? 'bg-sky-50/80 text-sky-700 border-sky-200/80'
                      : c.status === 'Done By Other' || c.status === 'Not Interested'
                        ? 'bg-slate-50 text-slate-600 border-slate-200/80'
                        : 'bg-rose-50/70 text-rose-700 border-rose-200/80';

            const accentBar =
              c.status === 'Policy Done'
                ? 'border-l-emerald-300'
                : c.status === 'Quote Sent'
                  ? 'border-l-indigo-300'
                  : c.status === 'Payment Pending'
                    ? 'border-l-amber-300'
                    : c.status === 'Interested'
                      ? 'border-l-sky-300'
                      : c.status === 'Done By Other' || c.status === 'Not Interested'
                        ? 'border-l-slate-200'
                        : 'border-l-rose-300';

            const vehicleDisplay = String(c.vehicle_number || '').trim() || '—';
            const cleanModel = [c.brand, c.model].filter(Boolean).join(' · ').trim() || c.vehicle_type || '';
            const lastFu = cFu.length > 0 ? cFu[cFu.length - 1] : null;
            const todayIso = getLocalTodayIso();
            const nextCallDate = lastFu?.next_followup_date || c.next_followup_date || '';
            const isOverdueCall = Boolean(nextCallDate && nextCallDate <= todayIso && c.status !== 'Policy Done' && c.status !== 'Done By Other' && c.status !== 'Not Interested');

            const callPriority =
              c.status === 'Policy Done'
                ? { label: 'POLICY DONE', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200/80' }
                : c.status === 'Done By Other' || c.status === 'Not Interested'
                  ? { label: 'CLOSED', cls: 'bg-slate-50 text-slate-500 border-slate-200/80' }
                  : exp.urgent || isOverdueCall
                    ? { label: 'CALL NOW', cls: 'bg-rose-50 text-rose-700 border-rose-200/90' }
                    : cFu.length === 0
                      ? { label: 'NEW CALL', cls: 'bg-amber-50 text-amber-700 border-amber-200/80' }
                      : { label: 'FOLLOW-UP', cls: 'bg-sky-50 text-sky-700 border-sky-200/80' };

            return (
              <div
                key={c.id}
                className={`rounded-2xl bg-white border border-slate-200 border-l-4 ${accentBar} shadow-2xs hover:shadow-sm hover:border-slate-300 transition-all`}
              >
                {/* Booking-Style Responsive Card Grid — Clean UI/UX */}
                <div className="p-3.5 grid grid-cols-1 xl:grid-cols-[minmax(0,2.2fr)_minmax(0,2.05fr)_minmax(145px,1.05fr)_minmax(105px,0.8fr)_auto] xl:items-center gap-2.5">
                  {/* Col 1: Gradient Avatar + Bold Customer Name + Status + Dialer */}
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="h-10 w-10 rounded-full bg-gradient-to-br from-blue-600 to-emerald-600 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-2xs">
                      {getInitials(c.customer_name)}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <button
                          type="button"
                          onClick={() => setWorkspaceClient(c)}
                          className="text-left text-sm font-black text-slate-900 hover:text-blue-700 hover:underline leading-tight cursor-pointer truncate"
                          style={{ fontWeight: 900 }}
                          title="Open 3-Column Advisor Workspace"
                        >
                          {formatTitleCase(c.customer_name)}
                        </button>
                        <span className={`px-2 py-0.5 rounded-full border text-[9.5px] font-black uppercase whitespace-nowrap ${callPriority.cls}`}>
                          {callPriority.label}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <a
                          href={`tel:${c.mobile_number}`}
                          className="inline-flex items-center gap-1 text-xs font-extrabold text-blue-700 hover:underline whitespace-nowrap tracking-wide"
                          style={{ fontWeight: 800 }}
                        >
                          <Phone className="w-3 h-3 text-blue-600" /> {c.mobile_number}
                        </a>
                        <select
                          value={c.status}
                          onChange={(e) => void handleQuickStatusChange(c.id, e.target.value)}
                          className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold cursor-pointer focus:outline-none ${statusBadge}`}
                          title="Change lead status instantly"
                        >
                          {INSURANCE_STATUSES.map((s) => (
                            <option key={s} value={s} className="bg-white text-slate-800 font-medium">
                              {s}
                            </option>
                          ))}
                        </select>
                        <select
                          value={latestHandler}
                          onChange={(e) => void handleQuickAssignCaller(c.id, e.target.value)}
                          className={`px-2 py-0.5 rounded-md border font-bold text-[10px] cursor-pointer focus:outline-none max-w-[140px] ${
                            latestHandler
                              ? 'bg-sky-50 text-sky-800 border-sky-200'
                              : 'bg-slate-50 text-slate-600 border-slate-200'
                          }`}
                          title="Assign Calling Team member"
                        >
                          <option value="">Unassigned</option>
                          {teamOptions.map((member) => (
                            <option key={member} value={member}>{member}</option>
                          ))}
                          <option value="__NEW__">+ Add New Member...</option>
                        </select>
                        {lastFu?.response && (
                          <span className="text-[10px] font-semibold text-slate-500">Last: {lastFu.response}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Col 2: Vehicle Thumbnail + Heavy Bold Gaadi Number + Type */}
                  {(() => {
                    const thumb = getVehicleThumb(c);
                    return (
                      <div className="rounded-xl bg-gradient-to-r from-slate-50 to-blue-50/40 border border-slate-200/80 text-slate-800 p-2.5 min-w-0 flex items-center gap-2.5">
                        <div
                          className="relative w-14 h-10 rounded-lg bg-white border border-slate-200 flex flex-col items-center justify-center shrink-0 overflow-hidden shadow-2xs"
                          title={thumb.alt}
                        >
                          <span className="text-sm leading-none">{thumb.emoji}</span>
                          <span className="text-[7.5px] font-black text-slate-500 leading-none mt-0.5 tracking-tight">
                            {thumb.tag}
                          </span>
                          {thumb.src && (
                            <img
                              src={thumb.src}
                              alt={thumb.alt}
                              loading="lazy"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                              className="absolute inset-0 w-full h-full object-contain bg-white p-0.5"
                            />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="text-sm font-extrabold font-mono tracking-wide text-slate-900 whitespace-nowrap" style={{ fontWeight: 900 }} title={vehicleDisplay}>
                              {vehicleDisplay}
                            </span>
                            <select
                              value={classifyVehicleCategory(c)}
                              onChange={(e) => void handleQuickVehicleTypeChange(c.id, e.target.value)}
                              className="rounded-md bg-white border border-slate-200 text-slate-700 text-[10px] font-bold px-1.5 py-0.5 cursor-pointer max-w-[130px] focus:outline-none hover:border-blue-300"
                              title="Change vehicle category"
                            >
                              {VEHICLE_CATEGORIES.map((cat) => (
                                <option key={cat.key} value={cat.key} className="bg-white text-slate-800">
                                  {cat.emoji} {cat.short}
                                </option>
                              ))}
                            </select>
                          </div>
                          {cleanModel && (
                            <p className="text-[10.5px] font-semibold text-slate-600 line-clamp-1" title={cleanModel}>{cleanModel}</p>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Col 3: Bold Expiry Date (or Inline Picker) */}
                  <div
                    className={`rounded-xl border px-3 py-2 min-w-0 ${
                      exp.urgent
                        ? 'bg-rose-50/80 border-rose-200 text-rose-800'
                        : c.previous_expiry_date
                          ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
                          : 'bg-amber-50/70 border-amber-200 text-amber-800'
                    }`}
                  >
                    {(!c.previous_expiry_date || editingExpiryId === c.id) ? (
                      <div className="flex items-center gap-1">
                        <ModernDatePicker
                          value={expiryDrafts[c.id] ?? c.previous_expiry_date ?? ''}
                          onChange={(val) => setExpiryDrafts((prev) => ({ ...prev, [c.id]: val }))}
                          placeholder="Expiry Date"
                          className="min-w-[130px] flex-1"
                        />
                        <button
                          type="button"
                          disabled={savingExpiryId === c.id}
                          onClick={() => void handleQuickExpirySave(c.id, expiryDrafts[c.id] ?? c.previous_expiry_date ?? '')}
                          className="px-1.5 py-0.5 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border border-emerald-200 font-bold text-[10px] disabled:opacity-60"
                        >
                          {savingExpiryId === c.id ? '...' : 'Save'}
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-1">
                        <div className="min-w-0">
                          <p className="text-[13px] font-extrabold leading-tight">{c.previous_expiry_date}</p>
                          <p className={`text-[9px] font-semibold truncate ${exp.urgent ? 'text-rose-600' : 'text-emerald-600'}`}>
                            {exp.label}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingExpiryId(c.id);
                            setExpiryDrafts((prev) => ({ ...prev, [c.id]: c.previous_expiry_date || '' }));
                          }}
                          className="p-1 rounded bg-white/80 hover:bg-white border border-slate-200/80 text-slate-500 hover:text-slate-800"
                          title="Edit expiry date"
                        >
                          <Edit3 className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Col 4: Follow-up Dots + Quotes Toggle + Best Numbers */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] min-w-0">
                    <div className="inline-flex items-center gap-1">
                      <span className="font-semibold text-slate-400 text-[9px]">FU</span>
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <span
                            key={n}
                            className={`h-1.5 w-1.5 rounded-full ${cFu.some((f) => f.followup_number === n) ? 'bg-sky-500' : 'bg-slate-200'}`}
                          />
                        ))}
                      </div>
                      <span className="font-bold text-slate-600 text-[9px]">{cFu.length}/5</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setExpandedClientId(isExpanded ? null : c.id)}
                      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full border font-semibold text-[10px] ${
                        cQt.length > 0 ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80' : 'bg-slate-50 text-slate-500 border-slate-200/80'
                      }`}
                    >
                      Q: {cQt.length}
                      {cQt.length > 0 && (isExpanded ? <ChevronUp className="w-2.5 h-2.5" /> : <ChevronDown className="w-2.5 h-2.5" />)}
                    </button>
                    {bestQuote && (
                      <span className="text-[9px] font-semibold text-emerald-700">
                        {formatINR(Math.max(0, bestQuote.q.total_premium - bestQuote.q.customer_discount))}
                        {totalMaxPayout > 0 ? ` · Pay ${formatINR(totalMaxPayout)}` : ''}
                      </span>
                    )}
                  </div>

                  {/* Col 5: Booking-Style Colored Actions */}
                  <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0 whitespace-nowrap pt-1 xl:pt-0 border-t xl:border-t-0 border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        const ts = parseExpiryTs(c.previous_expiry_date);
                        const days = ts === null ? 30 : Math.round((ts - todayUtcTs) / 86400000);
                        const msg = buildRenewalWaMessage(c, days);
                        void navigator.clipboard.writeText(msg);
                        showCrmToast('WhatsApp message copied (with all emojis) — paste in WhatsApp!', 'success');
                      }}
                      className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition cursor-pointer"
                      title="Copy WhatsApp message with all emojis"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <a
                      href={buildWaHref(
                        c.mobile_number,
                        buildRenewalWaMessage(c, (() => {
                          const ts = parseExpiryTs(c.previous_expiry_date);
                          if (ts === null) return 30;
                          return Math.round((ts - todayUtcTs) / 86400000);
                        })())
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="p-1.5 rounded-xl bg-green-600 hover:bg-green-700 text-white shadow-2xs transition"
                      title="Send 1-click WhatsApp Renewal Reminder"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setActiveClient(c)}
                      className="px-2.5 py-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-extrabold text-[11px] shadow-2xs transition cursor-pointer"
                    >
                      Follow-up
                    </button>
                    <button
                      type="button"
                      onClick={() => openQuoteModal(c)}
                      className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px] shadow-2xs transition cursor-pointer"
                    >
                      Quotes{cQt.length > 0 ? ` (${cQt.length})` : ''}
                    </button>
                    <button
                      type="button"
                      onClick={() => openDocsModal(c)}
                      className="px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-extrabold text-[11px] transition cursor-pointer"
                      title="RC, Prev Policy, Aadhaar Front/Back, PAN & Nominee Vault"
                    >
                      Docs{(() => {
                        const pd = (c.policy_done_data || {}) as Record<string, unknown>;
                        const cnt = [pd.rc_url, pd.prev_policy_url, pd.aadhaar_front_url, pd.aadhaar_back_url, pd.pan_url, pd.policy_url].filter(Boolean).length;
                        return cnt > 0 ? ` (${cnt}/6)` : '';
                      })()}
                    </button>
                    <button
                      type="button"
                      onClick={() => openPolicyModal(c)}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-extrabold text-[11px] shadow-2xs transition cursor-pointer"
                    >
                      Policy
                    </button>
                    <button
                      type="button"
                      onClick={() => { setForm({ ...emptyClient(staffName), ...c } as typeof form); setShowAdd(true); }}
                      className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-800 border border-slate-200 transition cursor-pointer"
                      title="Edit Customer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(c.id)}
                      className="p-1 rounded-lg bg-rose-50/70 hover:bg-rose-100 text-rose-500 hover:text-rose-700 border border-rose-200/60 transition"
                      title="Delete Customer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Expandable Inline Quotes Drawer */}
                {isExpanded && (
                  <div className="bg-slate-50 px-4 sm:px-5 py-4 border-t border-slate-200 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-[11px] font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                        <BadgePercent className="w-3.5 h-3.5 text-emerald-600" />
                        All Quotes Given to {c.customer_name} ({cQt.length})
                      </h4>
                      <button
                        type="button"
                        onClick={() => openQuoteModal(c)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px]"
                      >
                        <Plus className="w-3 h-3" /> Add / Manage Quotes
                      </button>
                    </div>
                    {parsedQuotes.length === 0 ? (
                      <p className="text-[11px] text-slate-500">No quotes saved yet. Click &ldquo;Add / Manage Quotes&rdquo; to record one.</p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {parsedQuotes.map(({ q, m }) => {
                          const finalPrice = Math.max(0, (Number(q.total_premium) || 0) - (Number(q.customer_discount) || 0));
                          return (
                            <div key={q.id} className="rounded-xl bg-white border border-slate-200 p-3 shadow-xs space-y-2 text-[11px]">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="font-extrabold text-slate-900 truncate">{q.insurer_company}</p>
                                  <p className="text-[10px] text-slate-500">{q.platform_name} &bull; {m.policy_type} &bull; {q.duration_months}m</p>
                                </div>
                                <span className="shrink-0 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold text-[10px]">{q.status}</span>
                              </div>
                              <div className="grid grid-cols-2 gap-1.5 text-[10px] bg-slate-50 rounded-lg p-2">
                                <div><span className="text-slate-500">Premium:</span> <strong className="text-slate-900">{formatINR(q.total_premium)}</strong></div>
                                <div><span className="text-slate-500">Discount:</span> <strong className="text-amber-700">{formatINR(q.customer_discount)}</strong></div>
                                <div><span className="text-slate-500">Final:</span> <strong className="text-blue-700">{formatINR(finalPrice)}</strong></div>
                                <div><span className="text-slate-500">Payout:</span> <strong className="text-emerald-700">{formatINR(m.expected_payout)}{m.payout_pct ? ` (${m.payout_pct}%)` : ''}</strong></div>
                                <div><span className="text-slate-500">Margin:</span> <strong className="text-indigo-700">{formatINR(q.our_margin)}</strong></div>
                                <div><span className="text-slate-500">NCB:</span> <strong>{q.ncb_pct}%</strong></div>
                              </div>
                              <div className="flex items-center justify-between gap-2 pt-0.5">
                                <span className="text-[10px] text-slate-600 font-semibold truncate">
                                  Handled by: <strong className="text-slate-900">{m.handled_by || '—'}</strong>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => openQuoteModal(c, q)}
                                  className="text-[10px] font-bold text-blue-600 hover:underline shrink-0"
                                >
                                  Edit Quote
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
        {filtered.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2 mt-2 text-[11px] shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-slate-600 font-semibold">
                Showing <strong className="text-slate-900">{pageStart + 1}–{pageEnd}</strong> of <strong className="text-slate-900">{filtered.length}</strong> &bull; Page <strong className="text-slate-900">{safePage}</strong> of <strong className="text-slate-900">{totalPages}</strong>
              </span>
              <select
                value={pageSize}
                onChange={(e) => { setPageSize(Number(e.target.value)); setCurrentPage(1); }}
                aria-label="Rows per page"
                className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-bold text-slate-700 cursor-pointer"
              >
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
                <option value={100}>100 / page</option>
                <option value={200}>200 / page</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => { setCurrentPage(1); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                  className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 font-bold text-slate-700 disabled:opacity-40"
                >
                  « First
                </button>
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => { setCurrentPage((p) => Math.max(1, p - 1)); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 font-bold text-slate-700 disabled:opacity-40"
                >
                  ‹ Prev
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((p) => p === 1 || p === totalPages || Math.abs(p - safePage) <= 2)
                  .map((p, idx, arr) => {
                    const prev = arr[idx - 1];
                    const showDots = prev && p - prev > 1;
                    return (
                      <Fragment key={p}>
                        {showDots && <span className="px-1 text-slate-400">…</span>}
                        <button
                          type="button"
                          onClick={() => { setCurrentPage(p); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                          className={`min-w-[28px] px-2 py-1 rounded-lg border font-bold transition ${
                            p === safePage
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-blue-50'
                          }`}
                        >
                          {p}
                        </button>
                      </Fragment>
                    );
                  })}
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => { setCurrentPage((p) => Math.min(totalPages, p + 1)); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 font-bold text-slate-700 disabled:opacity-40"
                >
                  Next ›
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => { setCurrentPage(totalPages); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                  className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 font-bold text-slate-700 disabled:opacity-40"
                >
                  Last »
                </button>
              </div>
          </div>
        )}
      </div>

      {/* Policy Done & Payout Modal */}
      {/* Policy Done & Complete Commission / Payout Settlement Modal */}
      {policyClient && (() => {
        const calc = computeInsuranceProfit({
          od: policyForm.od_amount,
          tp: policyForm.tp_amount,
          addon: policyForm.addon_amount,
          net: policyForm.net_amount,
          gst: policyForm.gst_amount,
          total: policyForm.premium_paid,
          basis: policyForm.payout_basis,
          payoutPct: policyForm.payout_pct,
          tpPayoutPct: policyForm.tp_payout_pct,
          flatPayout: policyForm.payout_expected,
          discount: policyForm.discount,
        });
        const pendingPayout = Math.max(0, policyForm.payout_expected - policyForm.payout_received);
        const recalcPolicy = (patch: Partial<typeof policyForm>) => {
          const next = { ...policyForm, ...patch };
          if ('od_amount' in patch || 'tp_amount' in patch || 'addon_amount' in patch) {
            next.net_amount = next.od_amount + next.tp_amount + next.addon_amount;
            next.gst_amount = Math.round(next.net_amount * 0.18);
            next.premium_paid = next.net_amount + next.gst_amount;
          } else if ('net_amount' in patch) {
            next.gst_amount = Math.round(next.net_amount * 0.18);
            next.premium_paid = next.net_amount + next.gst_amount;
          } else if ('gst_amount' in patch) {
            next.premium_paid = next.net_amount + next.gst_amount;
          }
          const cNext = computeInsuranceProfit({
            od: next.od_amount,
            tp: next.tp_amount,
            addon: next.addon_amount,
            net: next.net_amount,
            gst: next.gst_amount,
            total: next.premium_paid,
            basis: next.payout_basis,
            payoutPct: next.payout_pct,
            tpPayoutPct: next.tp_payout_pct,
            flatPayout: next.payout_expected,
            discount: next.discount,
          });
          if (next.payout_basis !== 'FLAT' && !('payout_expected' in patch)) {
            next.payout_expected = cNext.commission;
          }
          next.our_profit = next.payout_expected - next.discount;
          if (!('customer_payment' in patch) && ('discount' in patch || 'od_amount' in patch || 'tp_amount' in patch || 'net_amount' in patch || 'premium_paid' in patch)) {
            next.customer_payment = Math.max(0, next.premium_paid - next.discount);
          }
          setPolicyForm(next);
        };

        return (
          <div role="dialog" aria-modal="true" className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <form onSubmit={handleSavePolicy} className="bg-white rounded-2xl p-5 max-w-4xl w-full max-h-[92vh] overflow-y-auto space-y-4 text-xs shadow-2xl border border-slate-200">
              <div className="flex justify-between items-center border-b border-slate-200 pb-2.5">
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                    Policy Done, Commission &amp; Payout Settlement — {policyClient.vehicle_number}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {policyClient.customer_name} &bull; Exact OD/TP/Net payout auto-calculation, receiving bank account &amp; net profit proof
                  </p>
                </div>
                <button type="button" onClick={() => setPolicyClient(null)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 1. Policy Core Info */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
                <label className="space-y-1 md:col-span-2">
                  <span className="font-bold text-slate-700">Policy Company *</span>
                  <input required list="crm-indian-insurers" value={policyForm.policy_company} onChange={(e) => setPolicyForm({ ...policyForm, policy_company: e.target.value })} placeholder="Type letter to search insurer..." className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5" />
                </label>
                <label className="space-y-1 md:col-span-2">
                  <span className="font-bold text-slate-700">Policy Number *</span>
                  <input required value={policyForm.policy_number} onChange={(e) => setPolicyForm({ ...policyForm, policy_number: e.target.value.toUpperCase().trim() })} className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 font-mono uppercase" />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Customer Payment</span>
                  <select value={policyForm.payment_status} onChange={(e) => setPolicyForm({ ...policyForm, payment_status: e.target.value })} className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5">
                    <option>Paid</option><option>Partial</option><option>Pending</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Start Date</span>
                  <ModernDatePicker value={policyForm.policy_start_date} onChange={(val) => setPolicyForm({ ...policyForm, policy_start_date: val })} placeholder="Start Date" />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">Expiry Date</span>
                  <ModernDatePicker value={policyForm.policy_expiry_date} onChange={(val) => setPolicyForm({ ...policyForm, policy_expiry_date: val })} placeholder="Expiry Date" />
                </label>
              </div>

              {/* 2. Premium Breakdown (OD + TP + Add-on = Net -> GST -> Total Gross) */}
              <div className="rounded-xl bg-sky-50/40 border border-sky-200/80 p-3 space-y-2">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-800">
                  1. Premium Breakdown (Auto-sums Net + 18% GST = Gross Policy)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">OD Premium ₹</span>
                    <input type="number" value={policyForm.od_amount} onChange={(e) => recalcPolicy({ od_amount: Number(e.target.value) || 0 })} className="w-full rounded-lg border border-sky-300 bg-white px-2 py-1.5" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">TP Premium ₹</span>
                    <input type="number" value={policyForm.tp_amount} onChange={(e) => recalcPolicy({ tp_amount: Number(e.target.value) || 0 })} className="w-full rounded-lg border border-sky-300 bg-white px-2 py-1.5" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">Add-on ₹</span>
                    <input type="number" value={policyForm.addon_amount} onChange={(e) => recalcPolicy({ addon_amount: Number(e.target.value) || 0 })} className="w-full rounded-lg border border-sky-300 bg-white px-2 py-1.5" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-800">Net Premium ₹</span>
                    <input type="number" value={policyForm.net_amount} onChange={(e) => recalcPolicy({ net_amount: Number(e.target.value) || 0 })} className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-bold" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">GST ₹</span>
                    <input type="number" value={policyForm.gst_amount} onChange={(e) => recalcPolicy({ gst_amount: Number(e.target.value) || 0 })} className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-900">Total Gross ₹</span>
                    <input type="number" value={policyForm.premium_paid} onChange={(e) => recalcPolicy({ premium_paid: Number(e.target.value) || 0 })} className="w-full rounded-lg border border-slate-400 bg-white px-2 py-1.5 font-extrabold" />
                  </label>
                </div>
              </div>

              {/* 3. Commission / Payout Basis & Auto-Profit Calculator */}
              <div className="rounded-xl bg-emerald-50/40 border border-emerald-200/80 p-3 space-y-2.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">
                  2. Commission / Payout Calculation (Auto-Calculates Cost, Discount &amp; Net Profit)
                </p>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                  <label className="space-y-1">
                    <span className="font-bold text-emerald-900">Payout Basis</span>
                    <select
                      value={policyForm.payout_basis}
                      onChange={(e) => recalcPolicy({ payout_basis: e.target.value as typeof policyForm.payout_basis })}
                      className="w-full rounded-lg border border-emerald-300 bg-white px-2 py-1.5 font-semibold"
                    >
                      {PAYOUT_BASIS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </label>
                  {policyForm.payout_basis !== 'FLAT' && (
                    <label className="space-y-1">
                      <span className="font-semibold text-emerald-900">
                        {policyForm.payout_basis === 'SPLIT' ? 'OD Payout %' : `${policyForm.payout_basis} Payout %`}
                      </span>
                      <input
                        type="number"
                        step="0.5"
                        value={policyForm.payout_pct}
                        onChange={(e) => recalcPolicy({ payout_pct: Number(e.target.value) || 0 })}
                        className="w-full rounded-lg border border-emerald-300 bg-white px-2 py-1.5 font-bold"
                      />
                    </label>
                  )}
                  {policyForm.payout_basis === 'SPLIT' && (
                    <label className="space-y-1">
                      <span className="font-semibold text-emerald-900">TP Payout %</span>
                      <input
                        type="number"
                        step="0.5"
                        value={policyForm.tp_payout_pct}
                        onChange={(e) => recalcPolicy({ tp_payout_pct: Number(e.target.value) || 0 })}
                        className="w-full rounded-lg border border-emerald-300 bg-white px-2 py-1.5 font-bold"
                      />
                    </label>
                  )}
                  <label className="space-y-1">
                    <span className="font-bold text-emerald-800">Commission / Payout ₹</span>
                    <input
                      type="number"
                      value={policyForm.payout_expected}
                      onChange={(e) => recalcPolicy({ payout_expected: Number(e.target.value) || 0 })}
                      className="w-full rounded-lg border border-emerald-400 bg-white px-2 py-1.5 font-extrabold text-emerald-800"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-amber-800">Customer Discount ₹</span>
                    <input
                      type="number"
                      value={policyForm.discount}
                      onChange={(e) => recalcPolicy({ discount: Number(e.target.value) || 0 })}
                      className="w-full rounded-lg border border-amber-300 bg-white px-2 py-1.5 font-bold text-amber-800"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">Customer Paid ₹</span>
                    <input
                      type="number"
                      value={policyForm.customer_payment}
                      onChange={(e) => setPolicyForm({ ...policyForm, customer_payment: Number(e.target.value) || 0 })}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-bold"
                    />
                  </label>
                </div>

                {/* Live 4-Box Math Proof Bar */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  <div className="rounded-lg bg-white border border-slate-200 px-2.5 py-1.5">
                    <p className="text-[9px] font-bold uppercase text-slate-400">Policy Cost (After Comm.)</p>
                    <p className="text-sm font-black text-slate-800">{formatINR(calc.policyLandingCost)}</p>
                  </div>
                  <div className="rounded-lg bg-white border border-sky-200 px-2.5 py-1.5">
                    <p className="text-[9px] font-bold uppercase text-sky-600">Customer Final Price</p>
                    <p className="text-sm font-black text-sky-800">{formatINR(calc.customerFinal)}</p>
                  </div>
                  <div className="rounded-lg bg-white border border-amber-200 px-2.5 py-1.5">
                    <p className="text-[9px] font-bold uppercase text-amber-600">Discount Given</p>
                    <p className="text-sm font-black text-amber-800">{formatINR(policyForm.discount)}</p>
                  </div>
                  <div className="rounded-lg bg-emerald-100/80 border border-emerald-300 px-2.5 py-1.5">
                    <p className="text-[9px] font-bold uppercase text-emerald-700">OUR NET PROFIT</p>
                    <p className={`text-sm font-black ${policyForm.our_profit >= 0 ? 'text-emerald-900' : 'text-rose-700'}`}>
                      {formatINR(policyForm.our_profit)}
                    </p>
                  </div>
                </div>
              </div>

              {/* 4. Payout Receiving Account & Settlement Dates */}
              <div className="rounded-xl bg-indigo-50/40 border border-indigo-200/80 p-3 space-y-2">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-800">
                  3. Commission Receiving Account &amp; Settlement Tracking (Kiske Account Me Kab Aaya / Kab Aayega)
                </p>
                <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
                  <label className="space-y-1 md:col-span-2">
                    <span className="font-bold text-indigo-900">Receiving Bank / Account</span>
                    <input
                      list="insurance-payout-accounts"
                      value={policyForm.payout_account}
                      onChange={(e) => setPolicyForm({ ...policyForm, payout_account: e.target.value })}
                      placeholder="Select or type account"
                      className="w-full rounded-lg border border-indigo-300 bg-white px-2 py-1.5 font-semibold"
                    />
                    <datalist id="insurance-payout-accounts">
                      {PAYOUT_ACCOUNTS.map((acc) => <option key={acc} value={acc} />)}
                    </datalist>
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">Expected Date</span>
                    <ModernDatePicker value={policyForm.payout_expected_date} onChange={(val) => setPolicyForm({ ...policyForm, payout_expected_date: val })} placeholder="Expected Date" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-emerald-800">Received ₹</span>
                    <input
                      type="number"
                      value={policyForm.payout_received}
                      onChange={(e) => {
                        const rec = Number(e.target.value) || 0;
                        const status = rec <= 0 ? 'Pending' : rec >= policyForm.payout_expected && policyForm.payout_expected > 0 ? 'Received' : 'Partially Received';
                        setPolicyForm({ ...policyForm, payout_received: rec, payout_status: status });
                      }}
                      className="w-full rounded-lg border border-emerald-300 bg-white px-2 py-1.5 font-bold"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">Received Date</span>
                    <ModernDatePicker value={policyForm.payout_received_date} onChange={(val) => setPolicyForm({ ...policyForm, payout_received_date: val })} placeholder="Received Date" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">Payout Status</span>
                    <select value={policyForm.payout_status} onChange={(e) => setPolicyForm({ ...policyForm, payout_status: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-semibold">
                      <option value="Pending">Pending</option>
                      <option value="Approved">Approved</option>
                      <option value="Partially Received">Partially Received</option>
                      <option value="Received">Received</option>
                    </select>
                  </label>
                  <label className="space-y-1 md:col-span-3">
                    <span className="font-semibold text-slate-700">UTR / Reference No. (Bank Proof)</span>
                    <input value={policyForm.payout_utr} onChange={(e) => setPolicyForm({ ...policyForm, payout_utr: e.target.value.toUpperCase().trim() })} placeholder="e.g. UTR671515862388" className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono uppercase" />
                  </label>
                  <div className="md:col-span-3 flex items-end">
                    <div className={`w-full rounded-lg border px-3 py-1.5 font-extrabold ${
                      pendingPayout > 0 ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    }`}>
                      {pendingPayout > 0 ? `Pending Payout: ${formatINR(pendingPayout)}` : 'Payout Fully Settled ✓'}
                    </div>
                  </div>
                </div>
              </div>

              <DocumentUploadBox
                label="Policy Document (PDF / JPG / PNG / WEBP)"
                category="insurance-policies"
                maxSizeMb={5}
                initialUrl={policyForm.policy_url}
                onUploadComplete={(res) => setPolicyForm((p) => ({ ...p, policy_url: res?.url || res?.signedUrl || '' }))}
              />
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setPolicyClient(null)} className="px-4 py-2 rounded-xl border border-slate-300 bg-white font-bold">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-xs">Save Policy &amp; Payout</button>
              </div>
            </form>
          </div>
        );
      })()}

      {/* Permanent Customer Documents, KYC & Nominee Vault Modal */}
      {docsClient && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[95] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSaveDocsKyc} className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 text-xs">
            <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-xs px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 rounded-t-2xl">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-violet-600 shrink-0" />
                  <span className="truncate">Docs, KYC &amp; Nominee Vault — {docsClient.customer_name}</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                  {docsClient.mobile_number} &bull; <span className="font-mono font-bold text-slate-700">{docsClient.vehicle_number}</span> &bull; Ek baar save karne ke baad next renewal me dobara nahi mangna padega
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDocsClient(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                aria-label="Close docs modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* 1. Unified Document Upload Vault (7 Files) */}
              <div className="space-y-2.5">
                <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-violet-700">
                  1. Documents Vault (PDF / JPG / PNG / WEBP, max 5MB each)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  <DocumentUploadBox
                    label="RC Copy — Front"
                    category="insurance-rc-front"
                    maxSizeMb={5}
                    initialUrl={docsForm.rc_url}
                    onUploadComplete={(r) => setDocsForm((p) => ({ ...p, rc_url: r?.url || r?.signedUrl || '' }))}
                  />
                  <DocumentUploadBox
                    label="RC Copy — Back"
                    category="insurance-rc-back"
                    maxSizeMb={5}
                    initialUrl={docsForm.rc_back_url}
                    onUploadComplete={(r) => setDocsForm((p) => ({ ...p, rc_back_url: r?.url || r?.signedUrl || '' }))}
                  />
                  <DocumentUploadBox
                    label="Previous Insurance Policy"
                    category="insurance-prev-policy"
                    maxSizeMb={5}
                    initialUrl={docsForm.prev_policy_url}
                    onUploadComplete={(r) => setDocsForm((p) => ({ ...p, prev_policy_url: r?.url || r?.signedUrl || '' }))}
                  />
                  <DocumentUploadBox
                    label="Aadhaar Card — Front"
                    category="insurance-kyc"
                    maxSizeMb={5}
                    initialUrl={docsForm.aadhaar_front_url}
                    onUploadComplete={(r) => setDocsForm((p) => ({ ...p, aadhaar_front_url: r?.url || r?.signedUrl || '' }))}
                  />
                  <DocumentUploadBox
                    label="Aadhaar Card — Back"
                    category="insurance-kyc"
                    maxSizeMb={5}
                    initialUrl={docsForm.aadhaar_back_url}
                    onUploadComplete={(r) => setDocsForm((p) => ({ ...p, aadhaar_back_url: r?.url || r?.signedUrl || '' }))}
                  />
                  <DocumentUploadBox
                    label="PAN Card"
                    category="insurance-kyc"
                    maxSizeMb={5}
                    initialUrl={docsForm.pan_url}
                    onUploadComplete={(r) => setDocsForm((p) => ({ ...p, pan_url: r?.url || r?.signedUrl || '' }))}
                  />
                  <DocumentUploadBox
                    label="Current Issued Policy PDF"
                    category="insurance-policies"
                    maxSizeMb={5}
                    initialUrl={docsForm.policy_url}
                    onUploadComplete={(r) => setDocsForm((p) => ({ ...p, policy_url: r?.url || r?.signedUrl || '' }))}
                  />
                </div>
              </div>

              {/* 2. Owner KYC Details */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-sky-700">
                  2. Owner KYC Details (For Policy Generation)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">Owner Full Name (as per RC)</span>
                    <input
                      value={docsForm.owner_name}
                      onChange={(e) => setDocsForm({ ...docsForm, owner_name: e.target.value })}
                      onBlur={(e) => setDocsForm({ ...docsForm, owner_name: formatTitleCase(e.target.value) })}
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">Date of Birth (DOB)</span>
                    <ModernDatePicker value={docsForm.owner_dob} onChange={(val) => setDocsForm({ ...docsForm, owner_dob: val })} placeholder="Date of Birth" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">Email ID</span>
                    <input
                      type="email"
                      value={docsForm.owner_email}
                      onChange={(e) => setDocsForm({ ...docsForm, owner_email: e.target.value.toLowerCase().trim() })}
                      placeholder="owner@email.com"
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 lowercase"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">Aadhaar Number</span>
                    <input
                      value={docsForm.aadhaar_number}
                      onChange={(e) => setDocsForm({ ...docsForm, aadhaar_number: formatAadhaar(e.target.value) })}
                      placeholder="1234 5678 9012"
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 font-mono tracking-wider"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">PAN Number</span>
                    <input
                      value={docsForm.pan_number}
                      onChange={(e) => setDocsForm({ ...docsForm, pan_number: formatPan(e.target.value) })}
                      placeholder="ABCDE1234F"
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 font-mono uppercase tracking-wider"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">GST Number (Optional)</span>
                    <input
                      value={docsForm.gst_number}
                      onChange={(e) => setDocsForm({ ...docsForm, gst_number: formatGst(e.target.value) })}
                      placeholder="07ABCDE1234F1Z5"
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 font-mono uppercase tracking-wider"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">Pincode</span>
                    <input value={docsForm.pincode} onChange={(e) => setDocsForm({ ...docsForm, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })} placeholder="6 digits" className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 font-mono" />
                  </label>
                  <label className="space-y-1 sm:col-span-2 md:col-span-1">
                    <span className="font-semibold text-slate-700">Full Address</span>
                    <input value={docsForm.address} onChange={(e) => setDocsForm({ ...docsForm, address: e.target.value })} placeholder="As per Aadhaar / RC" className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5" />
                  </label>
                </div>
              </div>

              {/* 3. Vehicle Technical Info */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
                  3. Vehicle Technical Info (From RC / Old Policy)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">Chassis Number</span>
                    <input value={docsForm.chassis_number} onChange={(e) => setDocsForm({ ...docsForm, chassis_number: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') })} placeholder="e.g. MAT556002..." className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 font-mono uppercase tracking-wide" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">Engine Number</span>
                    <input value={docsForm.engine_number} onChange={(e) => setDocsForm({ ...docsForm, engine_number: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') })} className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 font-mono uppercase tracking-wide" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">Previous Policy Number</span>
                    <input value={docsForm.prev_policy_number} onChange={(e) => setDocsForm({ ...docsForm, prev_policy_number: e.target.value.toUpperCase().trim() })} className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 font-mono uppercase" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">Hypothecation / Financer Bank</span>
                    <input value={docsForm.hypothecation} onChange={(e) => setDocsForm({ ...docsForm, hypothecation: e.target.value })} placeholder="e.g. HDFC Bank / None" className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5" />
                  </label>
                </div>
              </div>

              {/* 4. Nominee & Appointee Details */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                  4. Nominee Details (Required for CPA &amp; Policy Issuance)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">Nominee Full Name</span>
                    <input
                      value={docsForm.nominee_name}
                      onChange={(e) => setDocsForm({ ...docsForm, nominee_name: e.target.value })}
                      onBlur={(e) => setDocsForm({ ...docsForm, nominee_name: formatTitleCase(e.target.value) })}
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">Relationship</span>
                    <select value={docsForm.nominee_relation} onChange={(e) => setDocsForm({ ...docsForm, nominee_relation: e.target.value })} className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5">
                      {['Spouse', 'Father', 'Mother', 'Son', 'Daughter', 'Brother', 'Sister', 'Other'].map((rel) => (
                        <option key={rel} value={rel}>{rel}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">Nominee Age</span>
                    <input type="number" value={docsForm.nominee_age} onChange={(e) => setDocsForm({ ...docsForm, nominee_age: e.target.value })} placeholder="Years" className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold text-slate-700">Nominee DOB</span>
                    <ModernDatePicker value={docsForm.nominee_dob} onChange={(val) => setDocsForm({ ...docsForm, nominee_dob: val })} placeholder="Nominee DOB" />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-semibold text-slate-700">Appointee Name (if nominee age &lt; 18)</span>
                    <input
                      value={docsForm.appointee_name}
                      onChange={(e) => setDocsForm({ ...docsForm, appointee_name: e.target.value })}
                      onBlur={(e) => setDocsForm({ ...docsForm, appointee_name: formatTitleCase(e.target.value) })}
                      placeholder="Optional"
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5"
                    />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-semibold text-slate-700">Appointee Relationship</span>
                    <input value={docsForm.appointee_relation} onChange={(e) => setDocsForm({ ...docsForm, appointee_relation: e.target.value })} placeholder="e.g. Father / Guardian" className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5" />
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    const waNo = reqForm.manager_whatsapp || reqForm.manager_phone || '';
                    const msg = [
                      `✅ *POLICY ISSUANCE KYC — URGENT TAXIS INSURANCE DESK*`,
                      `━━━━━━━━━━━━━━━━━━`,
                      `👤 *Customer:* *${formatTitleCase(docsClient.customer_name)}*`,
                      `🚗 *Vehicle No.:* *${docsClient.vehicle_number}*`,
                      `📞 *Customer Mobile:* ${docsClient.mobile_number || '—'}`,
                      ``,
                      `🪪 *KYC & DOCUMENTS*`,
                      `• *RC Copy:* ${docsForm.rc_url ? `✅ ${docsForm.rc_url}` : 'Pending'}`,
                      `• *Old Policy:* ${docsForm.prev_policy_url ? `✅ ${docsForm.prev_policy_url}` : 'Pending'}`,
                      `• *Aadhaar Front:* ${docsForm.aadhaar_front_url ? `✅ ${docsForm.aadhaar_front_url}` : 'Pending'}`,
                      `• *Aadhaar Back:* ${docsForm.aadhaar_back_url ? `✅ ${docsForm.aadhaar_back_url}` : 'Pending'}`,
                      `• *PAN Card:* ${docsForm.pan_url ? `✅ ${docsForm.pan_url}` : 'Pending'}`,
                      ``,
                      `👨‍👩‍👧 *NOMINEE DETAILS*`,
                      `• *Name:* ${docsForm.nominee_name || '—'} (${docsForm.nominee_relation || '—'})`,
                      `• *Age / DOB:* ${docsForm.nominee_age || '—'} yrs ${docsForm.nominee_dob ? `/ ${docsForm.nominee_dob}` : ''}`,
                      docsForm.appointee_name ? `• *Appointee:* ${docsForm.appointee_name} (${docsForm.appointee_relation || 'Guardian'})` : null,
                      ``,
                      `🙏 Quote approved — kripya final policy issue karke PDF share karein.`,
                      `*Urgent Taxis — Insurance Advisory Desk* 🚕✨`,
                    ].filter((x) => x !== null).join('\n');
                    if (waNo.replace(/\D/g, '').length >= 10) {
                      openWaHref(waNo, msg);
                    } else {
                      navigator.clipboard?.writeText(msg);
                      showCrmToast('KYC message copied! Add Broker WhatsApp no. in Quotes → Broker Manager.', 'success');
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-bold text-xs cursor-pointer"
                >
                  💬 Send KYC &amp; Nominee to Broker (WA)
                </button>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setDocsClient(null)} className="px-4 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-700">
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingDocs}
                    className="px-5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold shadow-xs disabled:opacity-60"
                  >
                    {savingDocs ? 'Saving...' : 'Save Docs, KYC & Nominee'}
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Stylish Excel / CSV Import Modal */}
      {showImport && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[85] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-5xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200/80 text-xs">
            {/* Modal Header */}
            <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-xs px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 rounded-t-2xl">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-blue-600 to-emerald-500 flex items-center justify-center text-white shadow-sm">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 leading-tight">
                    Import Insurance Data
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Upload Excel (<strong>.xlsx</strong>, <strong>.xls</strong>) or <strong>.csv</strong> &bull; Duplicates merge safely by Vehicle Number
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={downloadSampleExcel}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 text-slate-700 hover:text-blue-700 font-bold text-[11px] whitespace-nowrap transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  Sample .xlsx
                </button>
                <button
                  type="button"
                  onClick={() => { setShowImport(false); resetImportModal(); }}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
                  aria-label="Close import modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-5">
              {/* Stylish Drag & Drop Upload Zone */}
              <label
                onDragOver={(e) => { e.preventDefault(); setImportDragActive(true); }}
                onDragLeave={() => setImportDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setImportDragActive(false);
                  const dropped = Array.from(e.dataTransfer.files || []);
                  if (dropped.length > 0) void handleExcelOrCsvFiles(dropped);
                }}
                className={`group relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center cursor-pointer transition-all ${
                  importDragActive
                    ? 'border-blue-500 bg-blue-50/70 scale-[1.01]'
                    : importFileMeta
                      ? 'border-emerald-300 bg-emerald-50/40 hover:bg-emerald-50/70'
                      : 'border-slate-300 bg-slate-50/70 hover:border-blue-400 hover:bg-blue-50/40'
                }`}
              >
                <input
                  type="file"
                  multiple
                  accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                  className="hidden"
                  onChange={(e) => {
                    const picked = Array.from(e.target.files || []);
                    if (picked.length > 0) void handleExcelOrCsvFiles(picked);
                    e.target.value = '';
                  }}
                />
                <div className={`h-12 w-12 rounded-2xl flex items-center justify-center mb-3 transition ${
                  importFileMeta
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-white text-blue-600 shadow-sm border border-slate-200 group-hover:scale-105'
                }`}>
                  {importFileMeta ? <CheckCircle2 className="w-6 h-6" /> : <UploadCloud className="w-6 h-6" />}
                </div>
                {importFileMeta ? (
                  <div className="space-y-1.5">
                    <p className="text-sm font-extrabold text-slate-900">{importFileMeta.name}</p>
                    <p className="text-[11px] text-emerald-700 font-semibold">
                      {importFileMeta.sizeKb} &bull; {csvRows.length} total row(s) ready &bull; Click or drop more files to replace
                    </p>
                    {importFileList.length > 1 && (
                      <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                        {importFileList.map((f) => (
                          <span key={`${f.name}-${f.rows}`} className="px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-[10px] font-bold text-slate-700">
                            {f.name} ({f.rows})
                          </span>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); resetImportModal(); }}
                      className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-rose-300 hover:text-rose-700 text-slate-600 font-bold text-[11px] transition"
                    >
                      <X className="w-3 h-3" /> Remove file(s)
                    </button>
                  </div>
                ) : (
                  <>
                    <p className="text-sm font-extrabold text-slate-800">
                      Drag &amp; drop your file here, or <span className="text-blue-600 underline decoration-blue-300 underline-offset-2">browse</span>
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1">Supports spreadsheet files with a header row</p>
                    <div className="flex items-center gap-1.5 mt-3">
                      {['.XLSX', '.XLS', '.CSV'].map((ext) => (
                        <span key={ext} className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-bold text-slate-600">
                          {ext}
                        </span>
                      ))}
                    </div>
                  </>
                )}
              </label>

              {/* Mapping & Live Searchable Preview */}
              {csvHeaders.length > 0 && (() => {
                const mappedHeaderToField: Record<string, string> = {};
                for (const f of IMPORT_FIELDS) {
                  if (fieldMap[f.key]) {
                    mappedHeaderToField[fieldMap[f.key]] = f.label.replace(' *', '');
                  }
                }
                const missingRequired = IMPORT_FIELDS.filter((f) => f.label.includes('*') && !fieldMap[f.key]);
                const getFirstSample = (colName?: string) => {
                  if (!colName) return '';
                  const idx = csvHeaders.indexOf(colName);
                  if (idx < 0) return '';
                  for (const r of csvRows) {
                    const v = String(r[idx] || '').trim();
                    if (v) return v;
                  }
                  return '';
                };

                // Precompute O(1) lookup Sets & column indices ONCE (2,000x faster than clients.some inside 8,576-row loop!)
                const existingVehSet = new Set<string>();
                const existingMobSet = new Set<string>();
                const existingNameSet = new Set<string>();
                for (const c of clients) {
                  const cv = formatVehicleNumber(c.vehicle_number);
                  if (cv) existingVehSet.add(cv);
                  const cm = String(c.mobile_number || '').replace(/\D/g, '').slice(-10);
                  if (cm.length >= 10) existingMobSet.add(cm);
                  const cn = String(c.customer_name || '').trim().toLowerCase();
                  if (cn) existingNameSet.add(cn);
                }
                const colIdxFirst = fieldMap.customer_name ? csvHeaders.indexOf(fieldMap.customer_name) : -1;
                const colIdxLast = fieldMap.last_name ? csvHeaders.indexOf(fieldMap.last_name) : -1;
                const colIdxMob = fieldMap.mobile_number ? csvHeaders.indexOf(fieldMap.mobile_number) : -1;
                const colIdxVeh = fieldMap.vehicle_number ? csvHeaders.indexOf(fieldMap.vehicle_number) : -1;

                const classified = csvRows.map((r) => {
                  const first = colIdxFirst >= 0 ? String(r[colIdxFirst] || '').trim() : '';
                  const last = colIdxLast >= 0 ? String(r[colIdxLast] || '').trim() : '';
                  const name = last ? `${first} ${last}`.trim() : first;
                  const rawMob = colIdxMob >= 0 ? String(r[colIdxMob] || '').trim() : '';
                  const mobDigits = rawMob.replace(/\D/g, '').slice(-10);
                  const mob = mobDigits.length === 10 ? mobDigits : rawMob;
                  const veh = colIdxVeh >= 0 ? formatVehicleNumber(String(r[colIdxVeh] || '').trim()) : '';
                  const nameLower = name.toLowerCase();

                  const matchVeh = veh ? existingVehSet.has(veh) : false;
                  const matchMob = !veh && mobDigits.length >= 10 ? existingMobSet.has(mobDigits) : false;
                  const matchName = !veh && !matchMob && nameLower ? existingNameSet.has(nameLower) : false;

                  const mergeReason = matchVeh ? 'Vehicle' : matchMob ? 'Mobile' : matchName ? 'Name' : '';
                  const isAnyMatch = Boolean(mergeReason);
                  // Match backend rule: every non-empty row (has Name, Mobile, OR Vehicle) is importable; only totally empty rows are SKIP.
                  const action = isAnyMatch ? 'MERGE' : (!name && !mob && !veh) ? 'SKIP' : 'NEW';
                  const missingCols: string[] = [];
                  if (!name) missingCols.push('Name');
                  if (!mob) missingCols.push('Mobile');
                  if (!veh) missingCols.push('Vehicle');
                  return { row: r, name, mob, veh, action, mergeReason, missingCols };
                });
                const newCount = classified.filter((x) => x.action === 'NEW').length;
                const mergeCount = classified.filter((x) => x.action === 'MERGE').length;
                const skipCount = classified.filter((x) => x.action === 'SKIP').length;
                const q = importPreviewSearch.trim().toLowerCase();
                const previewRows = (q
                  ? classified.filter((x) => x.row.some((cell) => String(cell || '').toLowerCase().includes(q)))
                  : classified
                ).slice(0, 12);

                return (
                  <div className="space-y-4">
                    {/* Summary Pills + Headerless Toggle */}
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-extrabold text-slate-800">
                          Field Mapping ({csvHeaders.length} columns &bull; {csvRows.length} rows)
                        </span>
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 cursor-pointer bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                          <input
                            type="checkbox"
                            checked={importFirstRowHeader}
                            onChange={(e) => {
                              const next = e.target.checked;
                              setImportFirstRowHeader(next);
                              if (importRawMatrix.length > 0) {
                                detectAndBuildImport(importRawMatrix, next);
                              }
                            }}
                            className="accent-blue-600"
                          />
                          First row is header
                        </label>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] font-bold">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">NEW: {newCount}</span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">MERGE: {mergeCount}</span>
                        <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">SKIP: {skipCount}</span>
                      </div>
                    </div>

                    {/* Required Missing Warning */}
                    {missingRequired.length > 0 && (
                      <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 flex flex-wrap items-center gap-2 text-[11px] text-amber-900 font-semibold">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>
                          Required field(s) not mapped yet:{' '}
                          <strong>{missingRequired.map((m) => m.label.replace(' *', '')).join(', ')}</strong>.
                          Neeche dropdown se sahi Excel column select karein — uske baad <strong>NEW / MERGE</strong> count update ho jayega.
                        </span>
                      </div>
                    )}

                    {/* All Detected Spreadsheet Columns Inspector */}
                    <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                          All {csvHeaders.length} Detected Excel Columns
                        </span>
                        <span className="text-[10px] font-semibold text-slate-400">
                          {Object.keys(mappedHeaderToField).length} mapped &bull; {csvHeaders.length - Object.keys(mappedHeaderToField).length} unmapped
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {csvHeaders.map((h) => {
                          const target = mappedHeaderToField[h];
                          return (
                            <span
                              key={h}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                                target
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-slate-50 text-slate-600 border-slate-200'
                              }`}
                            >
                              {h}
                              {target && <span className="text-emerald-600 font-extrabold">&rarr; {target}</span>}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    {/* Mapping Grid with Live Sample Value */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                      {IMPORT_FIELDS.map((f) => {
                        const mappedCol = fieldMap[f.key] || '';
                        const mapped = Boolean(mappedCol);
                        const isReq = f.label.includes('*');
                        const sample = getFirstSample(mappedCol);
                        return (
                          <label
                            key={f.key}
                            className={`rounded-xl border p-2.5 space-y-1.5 block transition ${
                              mapped
                                ? 'border-emerald-200 bg-emerald-50/30'
                                : isReq
                                  ? 'border-amber-300 bg-amber-50/40'
                                  : 'border-slate-200 bg-white'
                            }`}
                          >
                            <span className={`font-bold flex items-center justify-between text-[11px] ${isReq ? 'text-slate-900' : 'text-slate-600'}`}>
                              <span>{f.label}</span>
                              {mapped ? (
                                <span className="px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-700 text-[9px] font-extrabold">Mapped</span>
                              ) : isReq ? (
                                <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 text-[9px] font-extrabold">Select Col</span>
                              ) : null}
                            </span>
                            <select
                              value={mappedCol}
                              onChange={(e) => setFieldMap({ ...fieldMap, [f.key]: e.target.value })}
                              className="w-full rounded-lg border border-slate-300 px-2 py-1.5 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                            >
                              <option value="">-- Skip column --</option>
                              {csvHeaders.map((h) => <option key={h} value={h}>{h}</option>)}
                            </select>
                            {mapped && (
                              <p className="text-[10px] text-slate-600 truncate" title={sample || '(empty in rows)'}>
                                Sample: <strong className="text-slate-900">{sample || '—'}</strong>
                              </p>
                            )}
                          </label>
                        );
                      })}
                    </div>

                    {/* Live Preview Search + FULL ALL-COLUMN Table */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-700">
                          Full Data Preview — All {csvHeaders.length} Columns (showing {previewRows.length} of {classified.length} rows)
                        </span>
                        <div className="relative w-full sm:w-64">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={importPreviewSearch}
                            onChange={(e) => setImportPreviewSearch(e.target.value)}
                            placeholder="Search any column value..."
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-[11px] focus:bg-white focus:border-blue-400 focus:outline-none"
                          />
                        </div>
                      </div>
                      <div className="overflow-x-auto border border-slate-200 rounded-xl">
                        <table className="w-full text-[11px] text-left whitespace-nowrap">
                          <thead className="bg-slate-50 font-bold text-slate-600 uppercase border-b border-slate-200">
                            <tr>
                              <th className="p-2.5 text-slate-400">#</th>
                              {csvHeaders.map((h) => {
                                const target = mappedHeaderToField[h];
                                return (
                                  <th key={h} className="p-2.5">
                                    <div className="text-[10px] text-slate-700 font-extrabold">{h}</div>
                                    {target && (
                                      <div className="text-[9px] text-emerald-600 font-bold normal-case">&rarr; {target}</div>
                                    )}
                                  </th>
                                );
                              })}
                              <th className="p-2.5 text-right sticky right-0 bg-slate-50 border-l border-slate-200">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {previewRows.length === 0 ? (
                              <tr><td colSpan={csvHeaders.length + 2} className="p-4 text-center text-slate-400">No matching preview rows.</td></tr>
                            ) : (
                              previewRows.map((x, i) => (
                                <tr key={i} className="hover:bg-slate-50">
                                  <td className="p-2.5 text-slate-400 font-mono">{i + 1}</td>
                                  {csvHeaders.map((h, ci) => {
                                    const val = String(x.row[ci] ?? '').trim();
                                    return (
                                      <td
                                        key={`${i}-${ci}`}
                                        className="p-2.5 max-w-[220px] truncate text-slate-700"
                                        title={val}
                                      >
                                        {val || <span className="text-slate-300">—</span>}
                                      </td>
                                    );
                                  })}
                                  <td className="p-2.5 text-right sticky right-0 bg-white border-l border-slate-100">
                                    {x.action === 'SKIP' ? (
                                      <span className="inline-block px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold text-[10px]">
                                        SKIP ({x.missingCols.join(', ')})
                                      </span>
                                    ) : x.action === 'MERGE' ? (
                                      <span className="inline-block px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                                        MERGE ({x.mergeReason})
                                      </span>
                                    ) : (
                                      <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">NEW</span>
                                    )}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Post-Import Summary Report Card */}
                    {importReport && (
                      <ImportReportCard
                        filename={importReport.filename}
                        summary={importReport.summary}
                        doneLabel="Done & View Leads"
                        onDone={() => {
                          setImportReport(null);
                          setShowImport(false);
                          resetImportModal();
                        }}
                      />
                    )}

                    {/* Footer Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={downloadSampleExcel}
                        className="sm:hidden inline-flex items-center gap-1 text-[11px] font-bold text-blue-600"
                      >
                        <Download className="w-3.5 h-3.5" /> Sample .xlsx
                      </button>
                      <div className="flex gap-2 ml-auto">
                        <button
                          type="button"
                          onClick={() => { setShowImport(false); resetImportModal(); }}
                          className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-bold text-slate-700"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={importing || newCount + mergeCount === 0}
                          onClick={() => void handleRunImport()}
                          className="px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-emerald-500 hover:opacity-95 text-white font-bold shadow-sm disabled:opacity-50"
                        >
                          {importing ? `Importing${importProgress ? ` (${importProgress})` : '...'}` : `Validate & Import (${newCount + mergeCount})`}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* WeConnect-Style Quick Call Disposition & Follow-up 1..5 Modal */}
      {activeClient && (() => {
        const prevFus = followupsByClient.get(activeClient.id) || [];
        const addDaysIso = (days: number) => {
          const d = new Date();
          d.setDate(d.getDate() + days);
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        };
        return (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[90] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSaveFollowup} className="bg-white rounded-2xl p-5 max-w-xl w-full space-y-3 text-xs shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex justify-between items-start border-b pb-2.5 gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Call Disposition &amp; Follow-up — {activeClient.vehicle_number}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {formatTitleCase(activeClient.customer_name)} &bull;{' '}
                  <a href={`tel:${activeClient.mobile_number}`} className="text-emerald-700 font-bold hover:underline">
                    {activeClient.mobile_number}
                  </a>
                </p>
              </div>
              <button type="button" onClick={() => setActiveClient(null)} className="font-bold text-slate-500 hover:text-slate-800 cursor-pointer">Close</button>
            </div>

            <div className="flex gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => {
                const exists = prevFus.some((f) => f.followup_number === n);
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setFuForm({ ...fuForm, followup_number: n })}
                    className={`flex-1 py-1.5 rounded-lg font-bold border cursor-pointer ${
                      fuForm.followup_number === n ? 'bg-blue-600 text-white border-blue-600' : exists ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    FU {n}
                  </button>
                );
              })}
            </div>

            {/* 1-Click Call Disposition Chips */}
            <div className="space-y-1.5">
              <span className="font-bold text-slate-700 block">Quick Call Result (1-Click Disposition)</span>
              <div className="flex flex-wrap gap-1.5">
                {INSURANCE_RESPONSES.map((r) => {
                  const selected = fuForm.response === r;
                  const cls = selected
                    ? r === 'Interested'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : r === 'Call Later'
                        ? 'bg-amber-600 text-white border-amber-600'
                        : r === 'Switched Off' || r === 'Not Reachable'
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100';
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setFuForm({ ...fuForm, response: r })}
                      className={`px-2.5 py-1 rounded-full border text-[11px] font-bold transition cursor-pointer ${cls}`}
                    >
                      {r}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="font-bold">Call Date</span>
                <ModernDatePicker value={fuForm.followup_date} onChange={(val) => setFuForm({ ...fuForm, followup_date: val })} placeholder="Call Date" />
              </label>
              <label className="space-y-1">
                <span className="font-bold">Called By (Team Member)</span>
                <select
                  value={fuForm.staff_name}
                  onChange={(e) => setFuForm({ ...fuForm, staff_name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2 py-1.5 font-semibold bg-white"
                >
                  <option value="">Select Caller...</option>
                  {Array.from(new Set([...(teamOptions || []), ...(fuForm.staff_name ? [fuForm.staff_name] : [])])).map((member) => (
                    <option key={member} value={member}>{member}</option>
                  ))}
                </select>
              </label>
              <div className="space-y-1 col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="font-bold">Next Follow-up / Callback Date</span>
                  <div className="flex flex-wrap gap-1">
                    {[
                      { label: 'Tomorrow', d: 1 },
                      { label: '+3 Days', d: 3 },
                      { label: '+7 Days', d: 7 },
                      { label: '+30 Days', d: 30 },
                    ].map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        onClick={() => setFuForm({ ...fuForm, next_followup_date: addDaysIso(s.d), reminder_active: true })}
                        className="px-2 py-0.5 rounded bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-[10px] font-bold cursor-pointer"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
                <ModernDatePicker value={fuForm.next_followup_date} onChange={(val) => setFuForm({ ...fuForm, next_followup_date: val })} placeholder="Next Follow-up Date" />
              </div>
            </div>

            <label className="space-y-1 block">
              <span className="font-bold">Call Remarks / Customer Feedback</span>
              <textarea value={fuForm.remarks} onChange={(e) => setFuForm({ ...fuForm, remarks: e.target.value })} placeholder="Customer ne kya bola, discount demand, next timing..." className="w-full rounded-lg border border-slate-300 px-2 py-1.5" rows={2} />
            </label>

            {prevFus.length > 0 && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 space-y-1">
                <p className="text-[10px] font-extrabold text-slate-600 uppercase">Previous Call History ({prevFus.length})</p>
                <div className="space-y-1 max-h-24 overflow-y-auto">
                  {prevFus.map((pf) => (
                    <div key={pf.id} className="text-[10px] text-slate-700 flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-slate-900">FU{pf.followup_number} ({pf.followup_date})</span>
                      <span className="px-1.5 py-0.2 rounded bg-white border border-slate-200 font-semibold">{pf.response}</span>
                      {pf.staff_name && <span className="text-blue-700">by {pf.staff_name}</span>}
                      {pf.remarks && <span className="text-slate-500">— {pf.remarks}</span>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              <label className="flex items-center gap-1.5 font-bold text-slate-700 cursor-pointer">
                <input type="checkbox" checked={fuForm.reminder_active} onChange={(e) => setFuForm({ ...fuForm, reminder_active: e.target.checked })} />
                Callback Reminder Active
              </label>
              <div className="flex gap-2">
                <button type="button" onClick={() => setActiveClient(null)} className="px-3 py-1.5 rounded-lg border border-slate-300 font-bold cursor-pointer">Close</button>
                <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer">Save Call FU {fuForm.followup_number}</button>
              </div>
            </div>
          </form>
        </div>
        );
      })()}

      {/* Full Multiple Quotes, Discount, Payout & Handler Modal */}
      {quoteClient && (() => {
        const clientQuotes = quotes.filter((q) => q.client_id === quoteClient.id);
        const finalCustomerPrice = Math.max(0, (Number(quoteForm.total_premium) || 0) - (Number(quoteForm.customer_discount) || 0));
        const liveComputedMargin = (Number(quoteForm.expected_payout) || 0) - (Number(quoteForm.customer_discount) || 0);

        return (
          <div role="dialog" aria-modal="true" className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 text-xs">
              {/* Modal Header */}
              <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-xs px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 rounded-t-2xl">
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                    <BadgePercent className="w-5 h-5 text-emerald-600 shrink-0" />
                    <span className="truncate">Quotes &amp; Payout Tracker — {quoteClient.customer_name}</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate" title={quoteClient.vehicle_number}>
                    {quoteClient.mobile_number} &bull; <span className="font-mono font-bold text-slate-700">{quoteClient.vehicle_number}</span> &bull; {clientQuotes.length} Quote(s)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => { setQuoteClient(null); setEditingQuoteId(null); }}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition shrink-0"
                  aria-label="Close quotes modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 space-y-5">
                {/* Banks / Insurance Companies Quoted Summary Strip */}
                {clientQuotes.length > 0 && (() => {
                  const insurerMap: Record<string, number> = {};
                  for (const q of clientQuotes) {
                    const key = String(q.insurer_company || 'Other').trim();
                    insurerMap[key] = (insurerMap[key] || 0) + 1;
                  }
                  const fileCount = clientQuotes.filter((q) => Boolean(q.document_url)).length;
                  return (
                    <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-900">
                          Hamari Di Hui Quotations — Banks / Insurers ({Object.keys(insurerMap).length})
                        </span>
                        <span className="text-[10px] font-bold text-blue-700">
                          {clientQuotes.length} Total Quote(s) &bull; {fileCount} PDF/Image Attached
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {Object.entries(insurerMap).map(([bank, cnt]) => (
                          <span key={bank} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-blue-200 text-blue-900 font-bold text-[11px] shadow-xs">
                            <ShieldCheck className="w-3 h-3 text-emerald-600" />
                            {bank}
                            {cnt > 1 && <span className="px-1.5 py-0.2 rounded-full bg-blue-100 text-blue-700 text-[9px]">{cnt}x</span>}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Saved Quotes List */}
                <div className="space-y-2.5">
                  <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Saved Quotes History ({clientQuotes.length})
                  </h4>
                  {clientQuotes.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center text-slate-500">
                      Abhi tak is customer ke liye koi quote save nahi hai. Neeche form se pehla quote add karein.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {clientQuotes.map((q, qIdx) => {
                        const m = parseQuoteMeta(q.notes, quoteClient.assigned_staff_name || '');
                        const finalPrice = Math.max(0, (Number(q.total_premium) || 0) - (Number(q.customer_discount) || 0));
                        const isEditingThis = editingQuoteId === q.id;
                        const docLower = String(q.document_url || '').toLowerCase().split('?')[0];
                        const isImgDoc = docLower.endsWith('.jpg') || docLower.endsWith('.jpeg') || docLower.endsWith('.png') || docLower.endsWith('.webp');
                        return (
                          <div
                            key={q.id}
                            className={`rounded-2xl border p-4 space-y-3 transition ${
                              isEditingThis ? 'border-blue-400 bg-blue-50/40 ring-2 ring-blue-500/20' : 'border-slate-200 bg-slate-50/60 hover:bg-white'
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="px-2 py-0.5 rounded-lg bg-slate-900 text-white text-[10px] font-black">
                                    Quote #{clientQuotes.length - qIdx}
                                  </span>
                                  <span className="text-sm font-extrabold text-slate-900">{q.insurer_company}</span>
                                  <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-bold text-slate-700">{q.platform_name}</span>
                                  <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">{m.policy_type}</span>
                                  <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold">{q.status}</span>
                                </div>
                                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                                  <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                                    <UserCheck className="w-3.5 h-3.5 text-blue-600" /> Handled by: <strong>{m.handled_by || '—'}</strong>
                                  </span>
                                  {(m.provider_name || m.provider_phone) && (
                                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold text-[10px]">
                                      Provider: {m.provider_name || 'Agent'}
                                      {m.provider_phone && (
                                        <a href={`tel:${m.provider_phone}`} className="inline-flex items-center gap-0.5 text-emerald-700 hover:underline font-mono">
                                          <Phone className="w-2.5 h-2.5" /> {m.provider_phone}
                                        </a>
                                      )}
                                    </span>
                                  )}
                                  <span>Duration: <strong>{q.duration_months}m</strong></span>
                                  <span>NCB: <strong>{q.ncb_pct}%</strong></span>
                                  {q.idv_value > 0 && <span>IDV: <strong>{formatINR(q.idv_value)}</strong></span>}
                                  {m.valid_until && <span>Valid till: <strong>{m.valid_until}</strong></span>}
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {(() => {
                                  const waHist = getWaHistoryMap(quoteClient);
                                  const qKey = `quote_${q.id}`;
                                  const sentInfo = waHist[qKey];
                                  const isFollowUp = Boolean(sentInfo && sentInfo.count > 0);
                                  const absDocUrl = q.document_url
                                    ? (/^https?:\/\//i.test(q.document_url)
                                        ? q.document_url
                                        : `${typeof window !== 'undefined' ? window.location.origin : 'https://urgenttaxis.com'}${q.document_url.startsWith('/') ? '' : '/'}${q.document_url}`)
                                    : '';
                                  const addonsText = (m.addon_items && m.addon_items.length > 0)
                                    ? m.addon_items.map((ai) => ai.name).join(', ')
                                    : (m.addons || 'Standard Coverage');
                                  const buildCustQuoteMsg = () => isFollowUp
                                    ? [
                                        `Namaste *${formatTitleCase(quoteClient.customer_name)} ji*,`,
                                        ``,
                                        `🔔 *FOLLOW-UP REMINDER #${sentInfo.count + 1} — INSURANCE QUOTATION*`,
                                        `🚗 Vehicle: *${quoteClient.vehicle_number}*`,
                                        quoteClient.last_policy_company ? `🏛️ Prev. Insurer: ${quoteClient.last_policy_company}` : null,
                                        `🏢 New Quote: *${q.insurer_company}* (${m.policy_type})`,
                                        `💰 Total Premium: *${formatINR(q.total_premium)}*`,
                                        (Number(q.customer_discount) || 0) > 0 ? `🎁 Special Discount: *${formatINR(q.customer_discount)}*` : null,
                                        `✅ *Final Payable: ${formatINR(finalPrice)}*`,
                                        absDocUrl ? `📄 Quotation PDF: ${absDocUrl}` : null,
                                        ``,
                                        `Kripya confirm karein taaki hum aapki policy turant issue kar sakein.`,
                                        `*Urgent Taxis — Insurance Desk* 🚕`,
                                      ].filter((x) => x !== null).join('\n')
                                    : [
                                        `Namaste *${formatTitleCase(quoteClient.customer_name)} ji*,`,
                                        ``,
                                        `📋 *INSURANCE QUOTATION — URGENT TAXIS*`,
                                        `━━━━━━━━━━━━━━━━━━`,
                                        `🚗 *Vehicle No.:* ${quoteClient.vehicle_number}`,
                                        `🏷️ *Make / Model:* ${[quoteClient.brand, quoteClient.model, quoteClient.variant, quoteClient.fuel_type].filter(Boolean).join(' ') || '—'}`,
                                        quoteClient.last_policy_company ? `🏛️ *Previous Insurer:* ${quoteClient.last_policy_company}` : null,
                                        quoteClient.previous_expiry_date ? `📅 *Previous Expiry:* ${formatWaDate(quoteClient.previous_expiry_date)}` : null,
                                        `🏢 *New Quote Insurer:* *${q.insurer_company}*`,
                                        `📑 *Policy Type:* ${m.policy_type} (${q.duration_months} Months)`,
                                        `💰 *Total Premium:* ${formatINR(q.total_premium)}`,
                                        `🛡️ *Add-ons Included:* ${addonsText}`,
                                        q.idv_value > 0 ? `🏷️ *IDV Value:* ${formatINR(q.idv_value)}` : null,
                                        `🎯 *NCB:* ${q.ncb_pct}%`,
                                        (Number(q.customer_discount) || 0) > 0 ? `🎁 *Our Discount:* ${formatINR(q.customer_discount)}` : null,
                                        `✅ *Final Payable:* *${formatINR(finalPrice)}*`,
                                        absDocUrl ? `📎 *Quotation Document:* ${absDocUrl}` : null,
                                        m.valid_until ? `⏳ *Valid Till:* ${m.valid_until}` : null,
                                        ``,
                                        `Policy issue karwane ke liye reply karein ya hume call karein.`,
                                        `Warm regards,`,
                                        `*Urgent Taxis — Insurance Advisory Desk* 🚕✨`,
                                      ].filter((x) => x !== null).join('\n');
                                  const custDigits = String(quoteClient.mobile_number || '').replace(/\D/g, '');
                                  return (
                                    <>
                                      {sentInfo && (
                                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[9px] font-bold text-emerald-700" title={`Last sent: ${sentInfo.lastAt}`}>
                                          ✓ Sent ×{sentInfo.count} ({sentInfo.lastAt})
                                        </span>
                                      )}
                                      {custDigits.length >= 10 && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            openWaHref(quoteClient.mobile_number, buildCustQuoteMsg());
                                            void recordWaSent(quoteClient, qKey, `Quote: ${q.insurer_company}`);
                                            showCrmToast(isFollowUp ? `Follow-up #${sentInfo.count + 1} opened on WhatsApp` : 'Quotation opened on WhatsApp for customer!', 'success');
                                          }}
                                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold text-[11px] text-white cursor-pointer ${
                                            isFollowUp ? 'bg-amber-600 hover:bg-amber-700' : 'bg-emerald-600 hover:bg-emerald-700'
                                          }`}
                                          title={isFollowUp ? 'Send follow-up reminder on WhatsApp' : 'Send full quotation details + PDF link on WhatsApp'}
                                        >
                                          <MessageCircle className="w-3 h-3" /> {isFollowUp ? `Follow-up WA (#${sentInfo.count + 1})` : 'Send to Customer'}
                                        </button>
                                      )}
                                    </>
                                  );
                                })()}
                                <button
                                  type="button"
                                  onClick={() => openQuoteModal(quoteClient, q)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-blue-400 hover:text-blue-700 font-bold text-[11px]"
                                >
                                  <Edit3 className="w-3 h-3" /> Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteQuote(q.id)}
                                  className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white transition"
                                  title="Delete Quote"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Financial Breakdown Grid */}
                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                              <div className="rounded-xl bg-white border border-slate-200 p-2.5">
                                <p className="text-[10px] font-bold text-slate-400 uppercase">Total Premium</p>
                                <p className="text-sm font-extrabold text-slate-900">{formatINR(q.total_premium)}</p>
                                <p className="text-[10px] text-slate-500">
                                  Net {formatINR(q.net_amount)}{m.gst_amount > 0 ? ` + GST ${formatINR(m.gst_amount)}` : ''}
                                </p>
                                {(m.od_amount > 0 || m.tp_amount > 0 || m.addon_amount > 0) && (
                                  <p className="text-[9px] text-slate-500 font-semibold mt-0.5">
                                    OD {formatINR(m.od_amount)} · TP {formatINR(m.tp_amount)}{m.addon_amount > 0 ? ` · Add ${formatINR(m.addon_amount)}` : ''}
                                  </p>
                                )}
                              </div>
                              <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-2.5">
                                <p className="text-[10px] font-bold text-amber-700 uppercase">Discount Given</p>
                                <p className="text-sm font-extrabold text-amber-900">{formatINR(q.customer_discount)}</p>
                              </div>
                              <div className="rounded-xl bg-blue-50/70 border border-blue-200 p-2.5">
                                <p className="text-[10px] font-bold text-blue-700 uppercase">Customer Final</p>
                                <p className="text-sm font-extrabold text-blue-900">{formatINR(finalPrice)}</p>
                              </div>
                              <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-2.5">
                                <p className="text-[10px] font-bold text-emerald-700 uppercase">Expected Payout</p>
                                <p className="text-sm font-extrabold text-emerald-900">{formatINR(m.expected_payout)}</p>
                                <p className="text-[10px] text-emerald-700 font-semibold">{m.payout_pct > 0 ? `${m.payout_pct}%` : '—'} &bull; {m.payout_status}</p>
                              </div>
                              <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-2.5">
                                <p className="text-[10px] font-bold text-indigo-700 uppercase">Our Net Margin</p>
                                <p className="text-sm font-extrabold text-indigo-900">{formatINR(q.our_margin)}</p>
                              </div>
                            </div>

                            {/* Condition, Add-ons & Notes */}
                            {(m.addons || m.payout_condition || m.user_notes || q.document_url) && (
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 pt-1 border-t border-slate-200/70">
                                {m.addons && <span><strong className="text-slate-800">Add-ons:</strong> {m.addons}</span>}
                                {m.payout_condition && <span><strong className="text-slate-800">Payout Condition:</strong> {m.payout_condition}</span>}
                                {m.user_notes && <span><strong className="text-slate-800">Notes:</strong> {m.user_notes}</span>}
                                {q.document_url && (
                                  <div className="w-full flex flex-wrap items-center gap-3 mt-1.5 pt-1.5 border-t border-slate-100">
                                    {isImgDoc && (
                                      <a href={q.document_url} target="_blank" rel="noreferrer" className="shrink-0">
                                        <img
                                          src={q.document_url}
                                          alt={`${q.insurer_company} quotation`}
                                          className="h-12 w-16 object-cover rounded-lg border border-slate-200 hover:scale-105 transition"
                                        />
                                      </a>
                                    )}
                                    <a
                                      href={q.document_url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-200 font-bold text-[11px] transition"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" />
                                      View Quotation ({isImgDoc ? 'Image' : 'PDF / File'})
                                    </a>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* NEW SECTION: Quotation Requirement, Old Policy / RC / Claim Status & Broker Manager Dispatch */}
                {(() => {
                  const qcPd = (quoteClient.policy_done_data || {}) as Record<string, unknown>;
                  const rcUrl = String(qcPd.rc_url || qcPd.rc_front_url || '');
                  const oldPolicyUrl = String(qcPd.prev_policy_url || qcPd.old_policy_url || qcPd.last_policy_url || '');
                  const toAbsUrl = (u: string) =>
                    /^https?:\/\//i.test(u)
                      ? u
                      : `${typeof window !== 'undefined' ? window.location.origin : 'https://urgenttaxis.com'}${u.startsWith('/') ? '' : '/'}${u}`;
                  const reqBrokerList = Array.from(
                    new Set([...brokerDirectory.map((b) => b.brokerName), ...INSURANCE_PLATFORMS])
                  );
                  const buildReqMessage = (includeGreeting = true) => {
                    const lastIns = cleanInsurerNameOnly(String(quoteClient.last_policy_company || '')) || 'Not specified';
                    const vehDesc = [quoteClient.brand, quoteClient.model, quoteClient.variant, quoteClient.fuel_type].filter(Boolean).join(' ').trim() || 'As per RC';
                    const expFmt = quoteClient.previous_expiry_date ? formatWaDate(quoteClient.previous_expiry_date) : 'Verify on RC / Old Policy';
                    const mgrGreeting = includeGreeting
                      ? reqForm.manager_name.trim()
                        ? `Namaste *${reqForm.manager_name.trim()} ji*${reqForm.broker_name ? ` (${reqForm.broker_name})` : ''},`
                        : reqForm.broker_name
                          ? `Namaste *${reqForm.broker_name} Team*,`
                          : null
                      : null;
                    const lines = [
                      mgrGreeting,
                      mgrGreeting ? `` : null,
                      `📋 *QUOTATION REQUEST — URGENT TAXIS INSURANCE DESK*`,
                      `━━━━━━━━━━━━━━━━━━`,
                      `👤 *Customer:* *${formatTitleCase(quoteClient.customer_name)}*`,
                      `🚗 *Vehicle No.:* *${quoteClient.vehicle_number}*`,
                      `🏷️ *Make / Model:* ${vehDesc}`,
                      `📅 *Prev. Expiry:* *${expFmt}*`,
                      `🏢 *Last Insurer:* ${lastIns}`,
                      ``,
                      `🔎 *POLICY & CLAIM REQUIREMENTS*`,
                      `• *Claim Status (Last Policy):* *${reqForm.claim_status}*`,
                      `• *Previous NCB:* *${reqForm.prev_ncb ? `${reqForm.prev_ncb}%` : 'Verify on Last Policy Copy'}*`,
                      `• *Break-in / Transfer:* ${reqForm.break_in_status}`,
                      `• *Required Policy Type:* *${reqForm.target_policy_type}*`,
                      `• *Policy Duration:* *${reqForm.policy_duration || '1 Yr OD + 1 Yr TP'}*`,
                      reqForm.target_idv.trim() ? `• *Target IDV:* *${reqForm.target_idv.trim()}*` : `• *Target IDV:* Best competitive IDV share karein`,
                      reqForm.selected_banks.length > 0
                        ? `• *Requested Insurers (${reqForm.selected_banks.length}):* ${reqForm.selected_banks.map((b) => b.replace(/ General Insurance$/, '')).join(', ')}`
                        : `• *Requested Insurers:* Best competitive quotes share karein`,
                      reqForm.selected_addons.length > 0 ? `• *Add-ons Needed:* ${reqForm.selected_addons.join(', ')}` : null,
                      reqForm.notes.trim() ? `• *Extra Requirements:* ${reqForm.notes.trim()}` : null,
                      ``,
                      `📎 *DOCUMENTS (RC & OLD POLICY)*`,
                      rcUrl ? `✅ *RC Copy (Download/View):* ${toAbsUrl(rcUrl)}` : `📄 *RC Copy:* ${quoteClient.rc_collected ? 'Collected _(attaching directly in chat)_' : 'Pending'}`,
                      oldPolicyUrl ? `✅ *Old Policy Copy (Download/View):* ${toAbsUrl(oldPolicyUrl)}` : `📄 *Old Policy Copy:* ${quoteClient.last_policy_collected ? 'Collected _(attaching directly in chat)_' : 'Pending'}`,
                      ``,
                      `🙏 Kindly share *best comparison quotation PDF* with *net/OD payout details* at the earliest.`,
                      ``,
                      `Warm regards,`,
                      `*Urgent Taxis — Insurance Advisory Desk* 🚕✨`,
                    ].filter((x) => x !== null);
                    return lines.join('\n');
                  };
                  const reqWaNo = reqForm.manager_whatsapp || reqForm.manager_phone;
                  const reqWaHref = reqWaNo.replace(/\D/g, '').length >= 10
                    ? buildWaHref(reqWaNo, buildReqMessage())
                    : '';

                  return (
                    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-xs font-extrabold text-indigo-950 uppercase tracking-wide flex items-center gap-1.5">
                            1. Old Policy, RC &amp; Claim Status — Send Requirement to Broker
                          </h4>
                          <p className="text-[10px] text-indigo-700">
                            Last policy claim status confirm karke RC + Old Policy ke saath ek click mein Broker Manager ko 4–5 banks ki quotation requirement bhejein.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowBrokerManager((v) => !v)}
                          className="px-3 py-1.5 rounded-xl bg-white border border-indigo-300 text-indigo-800 hover:bg-indigo-100 text-[10px] font-bold cursor-pointer"
                        >
                          {showBrokerManager ? 'Close Broker Manager' : '⚙ Manage Brokers / Managers'}
                        </button>
                      </div>

                      {/* Pre-saved Broker & Manager Directory Editor */}
                      {showBrokerManager && (
                        <div className="rounded-xl border border-indigo-200 bg-white p-3 space-y-2.5">
                          <div className="text-[11px] font-extrabold text-slate-800">
                            Broker &amp; Relationship Manager Directory (Add / Update Manager Anytime)
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                            <input
                              placeholder="Broker Name (e.g. Noori Insurance)"
                              value={brokerDraft.brokerName}
                              onChange={(e) => setBrokerDraft({ ...brokerDraft, brokerName: e.target.value })}
                              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px]"
                            />
                            <input
                              placeholder="Manager / RM Name"
                              value={brokerDraft.managerName}
                              onChange={(e) => setBrokerDraft({ ...brokerDraft, managerName: e.target.value })}
                              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px]"
                            />
                            <input
                              placeholder="📞 Calling Mobile (10-digit)"
                              value={brokerDraft.managerPhone}
                              onChange={(e) => setBrokerDraft({ ...brokerDraft, managerPhone: formatIndianPhone(e.target.value) })}
                              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-mono"
                            />
                            <input
                              placeholder="💬 WhatsApp No. (optional = same)"
                              value={brokerDraft.managerWhatsapp}
                              onChange={(e) => setBrokerDraft({ ...brokerDraft, managerWhatsapp: formatIndianPhone(e.target.value) })}
                              className="rounded-lg border border-emerald-300 bg-emerald-50/30 px-2.5 py-1.5 text-[11px] font-mono"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (!brokerDraft.brokerName.trim()) {
                                  showCrmToast('Broker name required', 'error');
                                  return;
                                }
                                saveBrokerDirectoryEntry(brokerDraft);
                                if (reqForm.broker_name.toLowerCase() === brokerDraft.brokerName.trim().toLowerCase()) {
                                  const callNo = formatIndianPhone(brokerDraft.managerPhone);
                                  const waNo = formatIndianPhone(brokerDraft.managerWhatsapp || brokerDraft.managerPhone);
                                  setReqForm((r) => ({
                                    ...r,
                                    manager_name: brokerDraft.managerName.trim(),
                                    manager_phone: callNo,
                                    manager_whatsapp: waNo,
                                  }));
                                }
                                showCrmToast(`Saved manager for ${brokerDraft.brokerName.trim()}`, 'success');
                                setBrokerDraft({ brokerName: '', managerName: '', managerPhone: '', managerWhatsapp: '' });
                              }}
                              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] cursor-pointer"
                            >
                              Save / Update
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pt-1">
                            {brokerDirectory.map((b) => (
                              <div key={b.brokerName} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[10px]">
                                <div className="min-w-0">
                                  <span className="font-bold text-slate-900">{b.brokerName}</span>
                                  <span className="text-slate-500"> &bull; {b.managerName || 'No Manager'}</span>
                                  <div className="text-[9px] text-slate-500 font-mono">
                                    📞 {b.managerPhone || '—'} &nbsp;|&nbsp; 💬 {b.managerWhatsapp || b.managerPhone || '—'}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setBrokerDraft({ brokerName: b.brokerName, managerName: b.managerName, managerPhone: b.managerPhone, managerWhatsapp: b.managerWhatsapp || b.managerPhone })}
                                  className="text-indigo-700 font-bold hover:underline shrink-0 cursor-pointer"
                                >
                                  Edit
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Old Policy / RC Status Strip */}
                      <div className="flex flex-wrap items-center gap-2 text-[10px]">
                        <span className={`px-2.5 py-1 rounded-full font-bold border ${rcUrl || quoteClient.rc_collected ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                          {rcUrl || quoteClient.rc_collected ? '✓ RC Attached' : '⚠ RC Pending'}
                        </span>
                        <span className={`px-2.5 py-1 rounded-full font-bold border ${oldPolicyUrl || quoteClient.last_policy_collected ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                          {oldPolicyUrl || quoteClient.last_policy_collected ? '✓ Old Policy Attached' : '⚠ Old Policy Pending'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setDocsClient(quoteClient)}
                          className="px-2.5 py-1 rounded-full bg-white border border-slate-300 text-slate-700 font-bold hover:bg-slate-100 cursor-pointer"
                        >
                          Upload / View RC &amp; Old Policy
                        </button>
                      </div>

                      {/* Requirement Fields Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
                        <label className="space-y-1">
                          <span className="font-bold text-slate-700">Last Policy Claim Status *</span>
                          <select
                            value={reqForm.claim_status}
                            onChange={(e) => {
                              const cs = e.target.value;
                              setReqForm((r) => ({ ...r, claim_status: cs, prev_ncb: cs === 'Claim Taken' ? '0' : r.prev_ncb }));
                            }}
                            className="w-full rounded-xl border border-indigo-200 bg-white px-2.5 py-2 font-semibold"
                          >
                            <option>No Claim (NCB Eligible)</option>
                            <option>Claim Taken</option>
                            <option>Not Confirmed</option>
                          </select>
                        </label>
                        <label className="space-y-1">
                          <span className="font-bold text-slate-700">Previous NCB (%) — Last Policy</span>
                          <select
                            value={reqForm.prev_ncb}
                            onChange={(e) => setReqForm({ ...reqForm, prev_ncb: e.target.value })}
                            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2"
                          >
                            <option value="">Check Last Policy (Verify)</option>
                            {['0', '20', '25', '35', '45', '50'].map((n) => (
                              <option key={n} value={n}>{n}%</option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-1">
                          <span className="font-bold text-slate-700">Required Policy Type</span>
                          <select
                            value={reqForm.target_policy_type}
                            onChange={(e) => setReqForm({ ...reqForm, target_policy_type: e.target.value })}
                            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2"
                          >
                            {QUOTE_POLICY_TYPES.map((pt) => <option key={pt} value={pt}>{pt}</option>)}
                          </select>
                        </label>

                        {/* Broker Selector with Auto-Fetch Manager Name & Mobile */}
                        <label className="space-y-1">
                          <span className="font-bold text-emerald-800">Select Broker (Auto-fetches RM)</span>
                          <select
                            value={reqForm.broker_name}
                            onChange={(e) => {
                              const bName = e.target.value;
                              const mgr = brokerOptions.managerByBroker.get(bName.toLowerCase());
                              setReqForm((r) => ({
                                ...r,
                                broker_name: bName,
                                manager_name: mgr?.managerName || '',
                                manager_phone: mgr?.managerPhone || '',
                                manager_whatsapp: mgr?.managerWhatsapp || mgr?.managerPhone || '',
                              }));
                            }}
                            className="w-full rounded-xl border border-emerald-300 bg-emerald-50/40 px-2.5 py-2 font-bold"
                          >
                            {reqBrokerList.map((b) => <option key={b} value={b}>{b}</option>)}
                          </select>
                        </label>
                        <label className="space-y-1">
                          <span className="font-bold text-slate-700">Broker Manager Name</span>
                          <input
                            value={reqForm.manager_name}
                            onChange={(e) => setReqForm({ ...reqForm, manager_name: e.target.value })}
                            placeholder="Auto-filled from Broker"
                            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="font-bold text-slate-700">📞 Calling Mobile No.</span>
                          <input
                            value={reqForm.manager_phone}
                            onChange={(e) => setReqForm({ ...reqForm, manager_phone: formatIndianPhone(e.target.value) })}
                            placeholder="10-digit calling no."
                            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="font-bold text-emerald-700">💬 WhatsApp No.</span>
                          <input
                            value={reqForm.manager_whatsapp}
                            onChange={(e) => setReqForm({ ...reqForm, manager_whatsapp: formatIndianPhone(e.target.value) })}
                            placeholder="10-digit WhatsApp no."
                            className="w-full rounded-xl border border-emerald-300 bg-emerald-50/30 px-2.5 py-2 font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="font-bold text-slate-700">Break-in / Transfer</span>
                          <select
                            value={reqForm.break_in_status}
                            onChange={(e) => setReqForm({ ...reqForm, break_in_status: e.target.value })}
                            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2"
                          >
                            {BREAK_IN_TRANSFER_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>{opt}</option>
                            ))}
                          </select>
                        </label>
                      </div>

                      {/* Manual Insurer Selection (Nothing pre-selected — choose customer demand!) */}
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-slate-700 text-[10px]">
                            Request Quotes From Banks / Insurers ({reqForm.selected_banks.length} selected — apni marzi se select karein):
                          </span>
                          <select
                            value=""
                            onChange={(e) => {
                              const picked = e.target.value;
                              if (!picked) return;
                              setReqForm((r) => ({
                                ...r,
                                selected_banks: r.selected_banks.includes(picked) ? r.selected_banks : [...r.selected_banks, picked],
                              }));
                            }}
                            className="rounded-lg border border-indigo-200 bg-white px-2 py-1 text-[10px] font-semibold text-indigo-800"
                          >
                            <option value="">+ Add any insurer company...</option>
                            {insurerOptions.map((ins) => (
                              <option key={ins} value={ins}>{ins}</option>
                            ))}
                          </select>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {Array.from(new Set([...DEFAULT_REQ_BANKS, ...reqForm.selected_banks])).map((bank) => {
                            const active = reqForm.selected_banks.includes(bank);
                            const shortName = bank.replace(/ General Insurance$/, '');
                            return (
                              <button
                                key={bank}
                                type="button"
                                onClick={() =>
                                  setReqForm((r) => ({
                                    ...r,
                                    selected_banks: active
                                      ? r.selected_banks.filter((x) => x !== bank)
                                      : [...r.selected_banks, bank],
                                  }))
                                }
                                className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition cursor-pointer ${
                                  active
                                    ? 'bg-indigo-600 text-white border-indigo-600'
                                    : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                                }`}
                              >
                                {active ? '✓ ' : '+ '}{shortName}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Multi-Broker Selection & Send To Multiple Brokers */}
                      <div className="rounded-xl border border-emerald-200 bg-white p-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-emerald-900 text-[10px]">
                            Select Multiple Brokers to Send ({reqForm.selected_brokers.length} selected):
                          </span>
                          <div className="flex items-center gap-1.5 text-[10px]">
                            <button
                              type="button"
                              onClick={() => setReqForm((r) => ({ ...r, selected_brokers: reqBrokerList }))}
                              className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold hover:bg-emerald-100 cursor-pointer"
                            >
                              Select All ({reqBrokerList.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => setReqForm((r) => ({ ...r, selected_brokers: [] }))}
                              className="px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-slate-600 font-bold hover:bg-slate-100 cursor-pointer"
                            >
                              Clear
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {reqBrokerList.map((bName) => {
                            const active = reqForm.selected_brokers.includes(bName);
                            const mgr = brokerOptions.managerByBroker.get(bName.toLowerCase());
                            const hasPhone = Boolean(mgr?.managerPhone && mgr.managerPhone.replace(/\D/g, '').length >= 10);
                            return (
                              <button
                                key={bName}
                                type="button"
                                onClick={() => {
                                  setReqForm((r) => {
                                    const next = active
                                      ? r.selected_brokers.filter((x) => x !== bName)
                                      : [...r.selected_brokers, bName];
                                    return {
                                      ...r,
                                      selected_brokers: next,
                                      broker_name: !active ? bName : r.broker_name,
                                      manager_name: !active ? (mgr?.managerName || '') : r.manager_name,
                                      manager_phone: !active ? (mgr?.managerPhone || '') : r.manager_phone,
                                      manager_whatsapp: !active ? (mgr?.managerWhatsapp || mgr?.managerPhone || '') : r.manager_whatsapp,
                                    };
                                  });
                                }}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border transition cursor-pointer ${
                                  active
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-emerald-50'
                                }`}
                              >
                                {active ? '✓ ' : '+ '}{bName}
                                {mgr?.managerName && (
                                  <span className={`text-[9px] font-normal ${active ? 'text-emerald-100' : 'text-slate-500'}`}>
                                    ({mgr.managerName})
                                  </span>
                                )}
                                <span className={`h-1.5 w-1.5 rounded-full ${hasPhone ? (active ? 'bg-lime-300' : 'bg-emerald-500') : 'bg-amber-400'}`} title={hasPhone ? `WhatsApp: ${mgr?.managerPhone}` : 'No mobile saved'} />
                              </button>
                            );
                          })}
                        </div>

                        {reqForm.selected_brokers.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                            {reqForm.selected_brokers.map((bName) => {
                              const mgr = brokerOptions.managerByBroker.get(bName.toLowerCase());
                              const callPhone = (bName === reqForm.broker_name && reqForm.manager_phone) ? reqForm.manager_phone : (mgr?.managerPhone || '');
                              const waPhone = (bName === reqForm.broker_name && reqForm.manager_whatsapp) ? reqForm.manager_whatsapp : (mgr?.managerWhatsapp || mgr?.managerPhone || '');
                              const rmName = (bName === reqForm.broker_name && reqForm.manager_name) ? reqForm.manager_name : (mgr?.managerName || 'Manager');
                              const digits = waPhone.replace(/\D/g, '');
                              const callDigits = callPhone.replace(/\D/g, '');
                              const bKey = `broker_${bName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
                              const bSent = getWaHistoryMap(quoteClient)[bKey];
                              const bIsFollowUp = Boolean(bSent && bSent.count > 0);
                              const docLinksSuffix = [
                                rcUrl ? `✅ *RC Copy:* ${toAbsUrl(rcUrl)}` : null,
                                oldPolicyUrl ? `✅ *Old Policy Copy:* ${toAbsUrl(oldPolicyUrl)}` : null,
                              ].filter(Boolean).join('\n');
                              const bMsg = bIsFollowUp
                                ? `Namaste *${rmName} ji* (${bName}),\n\n🔔 *FOLLOW-UP #${bSent.count + 1} — QUOTATION PENDING*\n🚗 Vehicle: *${quoteClient.vehicle_number}* (${quoteClient.customer_name})\n${docLinksSuffix ? `${docLinksSuffix}\n` : ''}Kripya comparison quotation PDF + net/OD payout details jaldi share kar dein.\n\n*Urgent Taxis — Insurance Desk* 🚕`
                                : `Namaste *${rmName} ji* (${bName}),\n\n${buildReqMessage(false)}`;
                              const waLink = digits.length >= 10
                                ? buildWaHref(waPhone, bMsg)
                                : '';
                              return (
                                <div key={bName} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[10px]">
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-bold text-slate-900 truncate">{bName}</span>
                                      {(() => {
                                        const hist = getWaHistoryMap(quoteClient);
                                        const f1 = hist[`${bKey}_fu1`];
                                        const f2 = hist[`${bKey}_fu2`];
                                        return (
                                          <>
                                            {f1 && (
                                              <span
                                                title={`Follow-up 1 sent: ${f1.lastAt ? new Date(f1.lastAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '—'}`}
                                                className="px-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[8px] font-bold text-emerald-700 whitespace-nowrap"
                                              >
                                                FU1 ✓{f1.count > 1 ? ` ×${f1.count}` : ''}
                                              </span>
                                            )}
                                            {f2 && (
                                              <span
                                                title={`Follow-up 2 sent: ${f2.lastAt ? new Date(f2.lastAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '—'}`}
                                                className="px-1.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[8px] font-bold text-amber-800 whitespace-nowrap"
                                              >
                                                FU2 ✓{f2.count > 1 ? ` ×${f2.count}` : ''}
                                              </span>
                                            )}
                                            {!f1 && !f2 && bSent && (
                                              <span
                                                title={`Last sent: ${bSent.lastAt ? new Date(bSent.lastAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '—'}`}
                                                className="px-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[8px] font-bold text-emerald-700 whitespace-nowrap"
                                              >
                                                ✓ Sent ×{bSent.count}
                                              </span>
                                            )}
                                            {(f1 || f2 || bSent) && clientQuotes.length === 0 && (
                                              <span className="px-1.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-[8px] font-bold text-rose-700 whitespace-nowrap">
                                                Quote Pending
                                              </span>
                                            )}
                                          </>
                                        );
                                      })()}
                                    </div>
                                    <div className="text-slate-500 truncate">{rmName} &bull; 📞 {callPhone || '—'} &bull; 💬 {waPhone || '—'}</div>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    {callDigits.length >= 10 && (
                                      <a
                                        href={`tel:+91${callDigits.slice(-10)}`}
                                        className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 font-bold"
                                        title={`Call ${callPhone}`}
                                      >
                                        Call
                                      </a>
                                    )}
                                    {waLink ? (
                                      <>
                                        <a
                                          href={buildWaHref(waPhone, `Namaste *${rmName} ji* (${bName}),\n\n${buildReqMessage(false)}`)}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          onClick={() => void recordWaSent(quoteClient, `${bKey}_fu1`, `Broker Follow-up 1: ${bName}`)}
                                          className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold whitespace-nowrap"
                                          title="Send full Quotation Request + RC & Old Policy links"
                                        >
                                          Follow-up 1
                                        </a>
                                        <a
                                          href={buildWaHref(
                                            waPhone,
                                            `Namaste *${rmName} ji* (${bName}),\n\n🔔 *FOLLOW-UP #2 — QUOTATION PENDING*\n🚗 *Vehicle:* *${quoteClient.vehicle_number}* (${quoteClient.customer_name})\n${quoteClient.previous_expiry_date ? `📅 *Prev. Expiry:* *${formatWaDate(quoteClient.previous_expiry_date)}*\n` : ''}${docLinksSuffix ? `${docLinksSuffix}\n` : ''}\n🙏 Kripya comparison quotation PDF + net/OD payout details jaldi share kar dein.\n\nWarm regards,\n*Urgent Taxis — Insurance Advisory Desk* 🚕✨`
                                          )}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          onClick={() => void recordWaSent(quoteClient, `${bKey}_fu2`, `Broker Follow-up 2: ${bName}`)}
                                          className="px-2 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold whitespace-nowrap"
                                          title="Send Follow-up 2 reminder + RC & Old Policy links"
                                        >
                                          Follow-up 2
                                        </a>
                                      </>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setShowBrokerManager(true);
                                          setBrokerDraft({ brokerName: bName, managerName: mgr?.managerName || '', managerPhone: callPhone, managerWhatsapp: '' });
                                        }}
                                        className="px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 font-bold cursor-pointer"
                                      >
                                        + Add WA
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Quotation Specs: Duration, Target IDV & Add-on Chips */}
                      <div className="rounded-xl border border-indigo-100 bg-white/80 p-3 space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <label className="space-y-0.5">
                            <span className="text-[10px] font-bold text-slate-600 uppercase">Policy Duration</span>
                            <select
                              value={reqForm.policy_duration}
                              onChange={(e) => setReqForm({ ...reqForm, policy_duration: e.target.value })}
                              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold"
                            >
                              <option value="1 Yr OD + 1 Yr TP">1 Yr OD + 1 Yr TP (Comprehensive)</option>
                              <option value="1 Yr TP Only">1 Yr TP Only (Third Party)</option>
                              <option value="1 Yr OD Only">1 Yr OD Only (Standalone OD)</option>
                              <option value="1 Yr OD + 3 Yr TP">1 Yr OD + 3 Yr TP (New Car)</option>
                              <option value="1 Yr OD + 5 Yr TP">1 Yr OD + 5 Yr TP (New 2W)</option>
                            </select>
                          </label>
                          <label className="space-y-0.5">
                            <span className="text-[10px] font-bold text-slate-600 uppercase">Target IDV (Optional)</span>
                            <input
                              value={reqForm.target_idv}
                              onChange={(e) => setReqForm({ ...reqForm, target_idv: e.target.value })}
                              placeholder="e.g. ₹4,50,000 or Max IDV"
                              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px]"
                            />
                          </label>
                        </div>
                        <div className="space-y-1">
                          <span className="text-[10px] font-bold text-slate-600 uppercase">
                            Add-ons Needed ({reqForm.selected_addons.length} selected)
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              'Zero Dep',
                              'Engine Protect',
                              'RTI (Return to Invoice)',
                              'Consumables',
                              'RSA (24x7)',
                              'Key Replacement',
                              'CPA Cover (₹15L)',
                              'Passenger Cover',
                              'IMT 23',
                            ].map((addon) => {
                              const active = reqForm.selected_addons.includes(addon);
                              return (
                                <button
                                  key={addon}
                                  type="button"
                                  onClick={() =>
                                    setReqForm((r) => ({
                                      ...r,
                                      selected_addons: active
                                        ? r.selected_addons.filter((x) => x !== addon)
                                        : [...r.selected_addons, addon],
                                    }))
                                  }
                                  className={`px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer transition ${
                                    active
                                      ? 'bg-indigo-600 text-white border-indigo-600'
                                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-indigo-50'
                                  }`}
                                >
                                  {active ? '✓ ' : '+ '}{addon}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* Extra Notes + 1-Click Send All */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <input
                          value={reqForm.notes}
                          onChange={(e) => setReqForm({ ...reqForm, notes: e.target.value })}
                          placeholder="Extra requirement (e.g. target IDV, CPA cover, Zero Dep, inspection time...)"
                          className="flex-1 min-w-[220px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-[11px]"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(buildReqMessage());
                              showCrmToast('Quotation requirement copied!', 'success');
                            }}
                            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-[11px] cursor-pointer"
                          >
                            Copy Requirement
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (reqForm.selected_brokers.length === 0) {
                                showCrmToast('Select at least 1 broker first', 'error');
                                return;
                              }
                              let opened = 0;
                              let missing = 0;
                              for (const bName of reqForm.selected_brokers) {
                                const mgr = brokerOptions.managerByBroker.get(bName.toLowerCase());
                                const phone = (bName === reqForm.broker_name && (reqForm.manager_whatsapp || reqForm.manager_phone))
                                  ? (reqForm.manager_whatsapp || reqForm.manager_phone)
                                  : (mgr?.managerWhatsapp || mgr?.managerPhone || '');
                                const rmName = (bName === reqForm.broker_name && reqForm.manager_name) ? reqForm.manager_name : (mgr?.managerName || 'Manager');
                                if (phone.replace(/\D/g, '').length >= 10) {
                                  const bKey = `broker_${bName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
                                  const bSent = getWaHistoryMap(quoteClient)[bKey];
                                  const docLinksSuffix = [
                                    rcUrl ? `✅ *RC Copy:* ${toAbsUrl(rcUrl)}` : null,
                                    oldPolicyUrl ? `✅ *Old Policy Copy:* ${toAbsUrl(oldPolicyUrl)}` : null,
                                  ].filter(Boolean).join('\n');
                                  const bMsg = (bSent && bSent.count > 0)
                                    ? `Namaste *${rmName} ji* (${bName}),\n\n🔔 *FOLLOW-UP #${bSent.count + 1} — QUOTATION PENDING*\n🚗 Vehicle: *${quoteClient.vehicle_number}* (${quoteClient.customer_name})\n${docLinksSuffix ? `${docLinksSuffix}\n` : ''}Kripya comparison quotation PDF + net/OD payout details jaldi share kar dein.\n\n*Urgent Taxis — Insurance Desk* 🚕`
                                    : `Namaste *${rmName} ji* (${bName}),\n\n${buildReqMessage(false)}`;
                                  openWaHref(phone, bMsg);
                                  void recordWaSent(quoteClient, bKey, `Broker: ${bName}`);
                                  opened += 1;
                                } else {
                                  missing += 1;
                                }
                              }
                              if (opened > 0) {
                                showCrmToast(`Opened WhatsApp for ${opened} broker(s)${missing > 0 ? ` (${missing} skipped — missing mobile)` : ''}`, 'success');
                              } else {
                                setShowBrokerManager(true);
                                showCrmToast('Add manager mobile numbers in Manage Brokers first', 'error');
                              }
                            }}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] shadow-xs cursor-pointer"
                          >
                            Send All Selected ({reqForm.selected_brokers.length})
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Add / Edit Quote Form */}
                {(() => {
                  const recalcQuote = (patch: Partial<typeof quoteForm>, mode?: 'od_tp_addon' | 'net' | 'gst' | 'total' | 'manual_payout') => {
                    setQuoteForm((prev) => {
                      const next = { ...prev, ...patch };
                      if (mode === 'od_tp_addon') {
                        next.net_amount = (Number(next.od_amount) || 0) + (Number(next.tp_amount) || 0) + (Number(next.addon_amount) || 0);
                        next.gst_amount = Math.round(next.net_amount * 0.18);
                        next.total_premium = next.net_amount + next.gst_amount;
                      } else if (mode === 'net') {
                        next.gst_amount = Math.round((Number(next.net_amount) || 0) * 0.18);
                        next.total_premium = (Number(next.net_amount) || 0) + next.gst_amount;
                      } else if (mode === 'gst') {
                        next.total_premium = (Number(next.net_amount) || 0) + (Number(next.gst_amount) || 0);
                      }
                      const calc = computeInsuranceProfit({
                        od: Number(next.od_amount) || 0,
                        tp: Number(next.tp_amount) || 0,
                        addon: Number(next.addon_amount) || 0,
                        net: Number(next.net_amount) || 0,
                        gst: Number(next.gst_amount) || 0,
                        total: Number(next.total_premium) || 0,
                        basis: next.payout_basis,
                        payoutPct: Number(next.payout_pct) || 0,
                        tpPayoutPct: Number(next.tp_payout_pct) || 0,
                        flatPayout: Number(next.expected_payout) || 0,
                        discount: Number(next.customer_discount) || 0,
                      });
                      if (mode !== 'manual_payout' && next.payout_basis !== 'FLAT') {
                        next.expected_payout = calc.commission;
                      }
                      next.our_margin = (Number(next.expected_payout) || 0) - (Number(next.customer_discount) || 0);
                      return next;
                    });
                  };

                  const syncAddonItems = (items: QuoteAddonItem[]) => {
                    const addonSum = items.reduce((s, it) => s + (Number(it.amount) || 0), 0);
                    const addonText = items
                      .map((it) => `${it.name}${it.amount > 0 ? ` (₹${Math.round(it.amount).toLocaleString('en-IN')})` : ''}${it.condition ? ` [${it.condition}]` : ''}`)
                      .join(', ');
                    recalcQuote({ addon_items: items, addon_amount: addonSum, addons: addonText }, 'od_tp_addon');
                  };

                  const staffDropdownList = Array.from(
                    new Set(
                      [...teamOptions, staffName, quoteForm.handled_by, quoteClient.assigned_staff_name || '']
                        .map((s) => s.trim())
                        .filter(Boolean)
                    )
                  );

                  const brokerQuery = quoteForm.provider_name.trim().toLowerCase();
                  const filteredBrokers = brokerOptions.directory.filter((b) =>
                    !brokerQuery ||
                    b.brokerName.toLowerCase().includes(brokerQuery) ||
                    b.rmName.toLowerCase().includes(brokerQuery) ||
                    b.phone.includes(brokerQuery)
                  );

                  const insurerQuery = quoteForm.insurer_company.trim().toLowerCase();
                  const filteredInsurers = insurerOptions.filter((ins) =>
                    !insurerQuery || ins.toLowerCase().includes(insurerQuery)
                  );

                  const brokerDetailsList = Array.from(
                    new Set([...INSURANCE_PLATFORMS, ...brokerOptions.directory.map((b) => b.brokerName), quoteForm.platform_name].filter(Boolean))
                  );

                  const payoutFormulaHint = (() => {
                    const pct = Number(quoteForm.payout_pct) || 0;
                    const tpPct = Number(quoteForm.tp_payout_pct) || 0;
                    if (quoteForm.payout_basis === 'FLAT') return 'Fixed ₹ Payout (no % dependency)';
                    if (quoteForm.payout_basis === 'NET') return `${pct}% of Net (${formatINR(quoteForm.net_amount)}) = ${formatINR(quoteForm.expected_payout)}`;
                    if (quoteForm.payout_basis === 'OD') return `${pct}% of OD (${formatINR(quoteForm.od_amount)}) = ${formatINR(quoteForm.expected_payout)}`;
                    if (quoteForm.payout_basis === 'TP') return `${pct}% of TP (${formatINR(quoteForm.tp_amount)}) = ${formatINR(quoteForm.expected_payout)}`;
                    if (quoteForm.payout_basis === 'TOTAL') return `${pct}% of Total (${formatINR(quoteForm.total_premium)}) = ${formatINR(quoteForm.expected_payout)}`;
                    return `OD ${pct}% (${formatINR(Math.round((quoteForm.od_amount * pct) / 100))}) + TP ${tpPct}% (${formatINR(Math.round((quoteForm.tp_amount * tpPct) / 100))})`;
                  })();

                  return (
                <form onSubmit={handleSaveQuote} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                      {editingQuoteId ? 'Edit Existing Quote' : 'Add New Quote'}
                    </h4>
                    {editingQuoteId && (
                      <button
                        type="button"
                        onClick={() => { setEditingQuoteId(null); setQuoteForm(emptyQuoteForm(quoteClient.assigned_staff_name || staffName)); }}
                        className="text-[11px] font-bold text-slate-500 hover:text-slate-800"
                      >
                        Cancel Edit (New Quote)
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                    {/* Handled By (Staff) Dropdown */}
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">Handled By (Staff) *</span>
                      <select
                        required
                        value={quoteForm.handled_by}
                        onChange={(e) => setQuoteForm({ ...quoteForm, handled_by: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-medium text-slate-800"
                      >
                        <option value="">-- Select Staff --</option>
                        {staffDropdownList.map((member) => (
                          <option key={member} value={member}>{member}</option>
                        ))}
                      </select>
                    </label>

                    {/* Broker / RM Name Searchable Dropdown with Name + Phone */}
                    <div className="space-y-1 relative">
                      <span className="font-bold text-slate-700 block">Broker / RM Name *</span>
                      <input
                        required
                        value={quoteForm.provider_name}
                        onFocus={() => setBrokerDropdownOpen(true)}
                        onBlur={() => setTimeout(() => setBrokerDropdownOpen(false), 160)}
                        onChange={(e) => {
                          const val = e.target.value;
                          const knownPhone = brokerOptions.phoneMap.get(val.trim().toLowerCase());
                          const knownBroker = brokerOptions.brokerByRm.get(val.trim().toLowerCase());
                          setQuoteForm((q) => ({
                            ...q,
                            provider_name: val,
                            provider_phone: knownPhone && !q.provider_phone ? knownPhone : q.provider_phone,
                            platform_name: knownBroker || q.platform_name,
                          }));
                          setBrokerDropdownOpen(true);
                        }}
                        placeholder="Search broker / RM name"
                        className="w-full rounded-xl border border-emerald-300 bg-emerald-50/30 px-2.5 py-2"
                      />
                      {brokerDropdownOpen && filteredBrokers.length > 0 && (
                        <div className="absolute left-0 right-0 top-full mt-1 z-30 max-h-48 overflow-y-auto rounded-xl border border-emerald-200 bg-white shadow-xl divide-y divide-slate-100">
                          {filteredBrokers.slice(0, 20).map((b) => (
                            <button
                              key={b.key}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setQuoteForm((q) => ({
                                  ...q,
                                  provider_name: b.rmName,
                                  provider_phone: b.phone || q.provider_phone,
                                  platform_name: b.brokerName || q.platform_name,
                                }));
                                setBrokerDropdownOpen(false);
                              }}
                              className="w-full text-left px-3 py-2 hover:bg-emerald-50 transition"
                            >
                              <div className="font-bold text-slate-900 text-[11px] flex items-center justify-between gap-2">
                                <span className="truncate">{b.rmName}</span>
                                <span className="text-[10px] font-semibold text-emerald-700 shrink-0">{b.brokerName}</span>
                              </div>
                              <div className="text-[10px] text-slate-500 font-mono">
                                {b.phone ? `📞 ${b.phone}` : 'No mobile saved yet'}
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Broker / RM Contact No. */}
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">Broker / RM Contact No.</span>
                      <input
                        value={quoteForm.provider_phone}
                        onChange={(e) => setQuoteForm({ ...quoteForm, provider_phone: formatIndianPhone(e.target.value) })}
                        placeholder="10-digit mobile"
                        className="w-full rounded-xl border border-emerald-300 bg-emerald-50/30 px-2.5 py-2 font-mono"
                      />
                    </label>

                    {/* Broker Details (renamed from Platform) — Auto-fetches Manager Name & Mobile */}
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">Broker Details</span>
                      <select
                        value={quoteForm.platform_name}
                        onChange={(e) => {
                          const bName = e.target.value;
                          const mgr = brokerOptions.managerByBroker.get(bName.toLowerCase());
                          setQuoteForm((q) => ({
                            ...q,
                            platform_name: bName,
                            provider_name: mgr?.managerName ? mgr.managerName : q.provider_name,
                            provider_phone: mgr?.managerPhone ? mgr.managerPhone : q.provider_phone,
                          }));
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2"
                      >
                        {brokerDetailsList.map((p) => <option key={p} value={p}>{p}</option>)}
                      </select>
                    </label>

                    {/* Insurer Company Searchable Dropdown */}
                    <div className="space-y-1 relative">
                      <span className="font-bold text-slate-700 block">Insurer Company *</span>
                      <input
                        required
                        value={quoteForm.insurer_company}
                        onFocus={() => setInsurerDropdownOpen(true)}
                        onBlur={() => setTimeout(() => setInsurerDropdownOpen(false), 160)}
                        onChange={(e) => {
                          setQuoteForm({ ...quoteForm, insurer_company: e.target.value });
                          setInsurerDropdownOpen(true);
                        }}
                        placeholder="Type letter to search insurer..."
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2"
                      />
                      {insurerDropdownOpen && (
                        <div className="absolute left-0 right-0 top-full mt-1 z-30 max-h-52 overflow-y-auto rounded-xl border border-blue-200 bg-white shadow-xl divide-y divide-slate-100">
                          {filteredInsurers.length === 0 ? (
                            <div className="px-3 py-2 text-[11px] text-slate-400">No matching insurer — custom value will be saved.</div>
                          ) : (
                            filteredInsurers.map((ins) => (
                              <button
                                key={ins}
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  setQuoteForm((q) => ({ ...q, insurer_company: ins }));
                                  setInsurerDropdownOpen(false);
                                }}
                                className="w-full text-left px-3 py-1.5 text-[11px] font-medium text-slate-800 hover:bg-blue-50 hover:text-blue-800 transition"
                              >
                                {ins}
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </div>

                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">Policy Type</span>
                      <select
                        value={quoteForm.policy_type}
                        onChange={(e) => setQuoteForm({ ...quoteForm, policy_type: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2"
                      >
                        {QUOTE_POLICY_TYPES.map((pt) => <option key={pt} value={pt}>{pt}</option>)}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">OD Premium (₹)</span>
                      <input
                        type="number"
                        value={quoteForm.od_amount}
                        onChange={(e) => recalcQuote({ od_amount: Number(e.target.value) || 0 }, 'od_tp_addon')}
                        className="w-full rounded-xl border border-blue-300 bg-blue-50/30 px-2.5 py-2"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">TP Premium (₹)</span>
                      <input
                        type="number"
                        value={quoteForm.tp_amount}
                        onChange={(e) => recalcQuote({ tp_amount: Number(e.target.value) || 0 }, 'od_tp_addon')}
                        className="w-full rounded-xl border border-blue-300 bg-blue-50/30 px-2.5 py-2"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">Add-on Premium (₹)</span>
                      <input
                        type="number"
                        value={quoteForm.addon_amount}
                        onChange={(e) => recalcQuote({ addon_amount: Number(e.target.value) || 0 }, 'od_tp_addon')}
                        className="w-full rounded-xl border border-blue-300 bg-blue-50/30 px-2.5 py-2"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">Net Premium (₹)</span>
                      <input
                        type="number"
                        value={quoteForm.net_amount}
                        onChange={(e) => recalcQuote({ net_amount: Number(e.target.value) || 0 }, 'net')}
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">GST / Tax (₹)</span>
                      <input
                        type="number"
                        value={quoteForm.gst_amount}
                        onChange={(e) => recalcQuote({ gst_amount: Number(e.target.value) || 0 }, 'gst')}
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-900">Total Premium (₹) *</span>
                      <input
                        type="number"
                        value={quoteForm.total_premium}
                        onChange={(e) => recalcQuote({ total_premium: Number(e.target.value) || 0 }, 'total')}
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-bold"
                      />
                    </label>

                    {/* Duration (Months) Dropdown: 3, 6, 9, 12 */}
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">Duration (Months)</span>
                      <select
                        value={quoteForm.duration_months}
                        onChange={(e) => setQuoteForm({ ...quoteForm, duration_months: Number(e.target.value) || 12 })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-semibold"
                      >
                        <option value={3}>3 Months</option>
                        <option value={6}>6 Months</option>
                        <option value={9}>9 Months</option>
                        <option value={12}>12 Months</option>
                      </select>
                    </label>

                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">IDV (₹)</span>
                      <input
                        type="number"
                        value={quoteForm.idv_value}
                        onChange={(e) => setQuoteForm({ ...quoteForm, idv_value: Number(e.target.value) || 0 })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">Last IDV (₹)</span>
                      <input
                        type="number"
                        value={quoteForm.last_idv_value}
                        onChange={(e) => setQuoteForm({ ...quoteForm, last_idv_value: Number(e.target.value) || 0 })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">NCB (%)</span>
                      <input
                        type="number"
                        value={quoteForm.ncb_pct}
                        onChange={(e) => setQuoteForm({ ...quoteForm, ncb_pct: Number(e.target.value) || 0 })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-amber-800">Customer Discount (₹)</span>
                      <input
                        type="number"
                        value={quoteForm.customer_discount}
                        onChange={(e) => recalcQuote({ customer_discount: Number(e.target.value) || 0 })}
                        className="w-full rounded-xl border border-amber-300 bg-amber-50/40 px-2.5 py-2 font-bold"
                      />
                    </label>

                    {/* Payout Mode (Percentage vs Fixed) & Condition Basis */}
                    <div className="sm:col-span-2 md:col-span-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold text-emerald-900 uppercase tracking-wide">
                          Payout Calculation &amp; Condition
                        </span>
                        <div className="inline-flex rounded-lg border border-emerald-300 bg-white p-0.5 text-[10px] font-bold">
                          <button
                            type="button"
                            onClick={() => recalcQuote({ payout_basis: quoteForm.payout_basis === 'FLAT' ? 'NET' : quoteForm.payout_basis })}
                            className={`px-2.5 py-1 rounded-md transition ${quoteForm.payout_basis !== 'FLAT' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                          >
                            Percentage (%)
                          </button>
                          <button
                            type="button"
                            onClick={() => recalcQuote({ payout_basis: 'FLAT', payout_pct: 0, tp_payout_pct: 0 }, 'manual_payout')}
                            className={`px-2.5 py-1 rounded-md transition ${quoteForm.payout_basis === 'FLAT' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                          >
                            Fixed (₹)
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2.5">
                        <label className="space-y-1">
                          <span className="font-bold text-emerald-800">Payout On (Basis)</span>
                          <select
                            value={quoteForm.payout_basis}
                            onChange={(e) => {
                              const basis = e.target.value as typeof quoteForm.payout_basis;
                              recalcQuote({ payout_basis: basis }, basis === 'FLAT' ? 'manual_payout' : undefined);
                            }}
                            className="w-full rounded-xl border border-emerald-300 bg-white px-2.5 py-2 text-[11px] font-semibold"
                          >
                            {PAYOUT_BASIS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>{opt.label}</option>
                            ))}
                          </select>
                        </label>

                        {quoteForm.payout_basis !== 'FLAT' && (
                          <label className="space-y-1">
                            <span className="font-bold text-emerald-800">
                              {quoteForm.payout_basis === 'SPLIT' ? 'OD Payout (%)' : `Payout (%)`}
                            </span>
                            <input
                              type="number"
                              step="0.5"
                              value={quoteForm.payout_pct}
                              onChange={(e) => recalcQuote({ payout_pct: Number(e.target.value) || 0 })}
                              className="w-full rounded-xl border border-emerald-300 bg-white px-2.5 py-2"
                            />
                          </label>
                        )}

                        {quoteForm.payout_basis === 'SPLIT' && (
                          <label className="space-y-1">
                            <span className="font-bold text-emerald-800">TP Payout (%)</span>
                            <input
                              type="number"
                              step="0.5"
                              value={quoteForm.tp_payout_pct}
                              onChange={(e) => recalcQuote({ tp_payout_pct: Number(e.target.value) || 0 })}
                              className="w-full rounded-xl border border-emerald-300 bg-white px-2.5 py-2"
                            />
                          </label>
                        )}

                        <label className="space-y-1">
                          <span className="font-bold text-emerald-800">Expected Payout (₹)</span>
                          <input
                            type="number"
                            value={quoteForm.expected_payout}
                            onChange={(e) => recalcQuote({ expected_payout: Number(e.target.value) || 0 }, 'manual_payout')}
                            className="w-full rounded-xl border border-emerald-400 bg-white px-2.5 py-2 font-bold text-emerald-800"
                          />
                        </label>

                        <label className="space-y-1">
                          <span className="font-bold text-slate-700">Payout Status</span>
                          <select
                            value={quoteForm.payout_status}
                            onChange={(e) => setQuoteForm({ ...quoteForm, payout_status: e.target.value })}
                            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2"
                          >
                            {PAYOUT_STATUSES.map((ps) => <option key={ps} value={ps}>{ps}</option>)}
                          </select>
                        </label>

                        <label className="space-y-1">
                          <span className="font-bold text-indigo-800">Our Net Margin (₹)</span>
                          <input
                            type="number"
                            value={quoteForm.our_margin}
                            onChange={(e) => setQuoteForm({ ...quoteForm, our_margin: Number(e.target.value) || 0 })}
                            className="w-full rounded-xl border border-indigo-300 bg-indigo-50/70 px-2.5 py-2 font-bold text-indigo-900"
                          />
                        </label>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-emerald-800 bg-white/80 rounded-lg px-2.5 py-1.5 border border-emerald-100">
                        <span><strong>Dependency:</strong> {payoutFormulaHint}</span>
                        <span className="text-indigo-800">
                          <strong>Profit Formula:</strong> Customer Final ({formatINR(quoteForm.total_premium)} − {formatINR(quoteForm.customer_discount)} = {formatINR(finalCustomerPrice)}) &bull; Profit = Payout ({formatINR(quoteForm.expected_payout)}) − Disc ({formatINR(quoteForm.customer_discount)}) = <strong>{formatINR(liveComputedMargin)}</strong>
                        </span>
                      </div>
                    </div>

                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">Quote Status</span>
                      <select
                        value={quoteForm.status}
                        onChange={(e) => setQuoteForm({ ...quoteForm, status: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2"
                      >
                        {INSURANCE_QUOTE_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-700">Quote Valid Until</span>
                      <ModernDatePicker
                        value={quoteForm.valid_until}
                        onChange={(val) => setQuoteForm({ ...quoteForm, valid_until: val })}
                        placeholder="Quote Valid Until"
                      />
                    </label>
                    <label className="space-y-1 sm:col-span-2">
                      <span className="font-bold text-slate-700">Payout Condition / Eligibility</span>
                      <input
                        value={quoteForm.payout_condition}
                        onChange={(e) => setQuoteForm({ ...quoteForm, payout_condition: e.target.value })}
                        placeholder="e.g. Payout on OD only, min 20% NCB required"
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2"
                      />
                    </label>

                    {/* Add-ons / Coverage Dropdown Picker with Amount & Condition */}
                    <div className="sm:col-span-2 md:col-span-4 rounded-xl border border-blue-200 bg-white p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-800">Add-ons / Coverage (Select with Amount &amp; Condition)</span>
                        <select
                          value={addonPickerVal}
                          onChange={(e) => {
                            const selectedName = e.target.value;
                            setAddonPickerVal('');
                            if (!selectedName) return;
                            const preset = QUOTE_ADDON_CATALOG.find((a) => a.name === selectedName);
                            if (!preset) return;
                            if (quoteForm.addon_items.some((it) => it.name === preset.name)) return;
                            syncAddonItems([
                              ...quoteForm.addon_items,
                              { name: preset.name, amount: preset.defaultAmount, condition: preset.condition },
                            ]);
                          }}
                          className="rounded-xl border border-blue-300 bg-blue-50/50 px-2.5 py-1.5 text-[11px] font-bold text-blue-900"
                        >
                          <option value="">+ Select Add-on Service (Zero Dep, RSA, Engine Protect, IMT-23...)</option>
                          {QUOTE_ADDON_CATALOG.map((a) => (
                            <option
                              key={a.name}
                              value={a.name}
                              disabled={quoteForm.addon_items.some((it) => it.name === a.name)}
                            >
                              {a.name} — ₹{a.defaultAmount} ({a.condition})
                            </option>
                          ))}
                        </select>
                      </div>

                      {quoteForm.addon_items.length > 0 && (
                        <div className="space-y-1.5">
                          {quoteForm.addon_items.map((item, idx) => (
                            <div key={item.name} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                              <div className="sm:col-span-4 font-bold text-slate-800 text-[11px] truncate">{item.name}</div>
                              <div className="sm:col-span-2 flex items-center gap-1">
                                <span className="text-slate-500 text-[10px]">₹</span>
                                <input
                                  type="number"
                                  value={item.amount}
                                  onChange={(e) => {
                                    const next = quoteForm.addon_items.map((it, i) =>
                                      i === idx ? { ...it, amount: Number(e.target.value) || 0 } : it
                                    );
                                    syncAddonItems(next);
                                  }}
                                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold"
                                />
                              </div>
                              <div className="sm:col-span-5">
                                <input
                                  value={item.condition}
                                  onChange={(e) => {
                                    const next = quoteForm.addon_items.map((it, i) =>
                                      i === idx ? { ...it, condition: e.target.value } : it
                                    );
                                    syncAddonItems(next);
                                  }}
                                  placeholder="Applicable condition"
                                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-[10px] text-slate-600"
                                />
                              </div>
                              <div className="sm:col-span-1 text-right">
                                <button
                                  type="button"
                                  onClick={() => syncAddonItems(quoteForm.addon_items.filter((_, i) => i !== idx))}
                                  className="text-rose-500 hover:text-rose-700 font-bold text-xs px-1"
                                  title="Remove add-on"
                                >
                                  ✕
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <input
                        value={quoteForm.addons}
                        onChange={(e) => setQuoteForm({ ...quoteForm, addons: e.target.value })}
                        placeholder="Zero Dep, RSA, Engine Protect, IMT-23 (auto-filled when you pick above, or type custom)"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px]"
                      />
                    </div>

                    <div className="sm:col-span-2 md:col-span-4 space-y-2">
                      <AdminFileDropzone
                        title="Quotation File (max 5MB)"
                        accept="application/pdf,image/jpeg,image/png,image/webp"
                        formats={['PDF', 'JPG', 'PNG', 'WEBP']}
                        compact
                        subtitle="Is bank/company ki quotation PDF ya screenshot direct yaha upload karein"
                        uploadedUrl={quoteForm.document_url || undefined}
                        fileName={quoteForm.document_url ? 'Quotation File Uploaded' : undefined}
                        uploading={uploadingQuoteDoc}
                        disabled={uploadingQuoteDoc}
                        onFilesSelected={(files) => {
                          const f = files[0];
                          if (f) void handleUploadQuoteDoc(f, 'modal');
                        }}
                        onRemove={() => setQuoteForm((q) => ({ ...q, document_url: '' }))}
                      />
                      <input
                        value={quoteForm.document_url}
                        onChange={(e) => setQuoteForm({ ...quoteForm, document_url: e.target.value })}
                        placeholder="Optional: or paste external quotation link (https://...)"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px]"
                      />
                    </div>

                    <label className="space-y-1 sm:col-span-2 md:col-span-4">
                      <span className="font-bold text-slate-700">Internal Notes / Remarks</span>
                      <textarea
                        rows={2}
                        value={quoteForm.user_notes}
                        onChange={(e) => setQuoteForm({ ...quoteForm, user_notes: e.target.value })}
                        placeholder="Customer discussion, negotiation details, renewal terms..."
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2"
                      />
                    </label>
                  </div>

                  {/* Live Deal Summary Bar (Soft Pastel) */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-100 border border-slate-200 text-slate-800 px-4 py-3 text-[11px]">
                    <div className="flex flex-wrap items-center gap-4">
                      <span>Customer Final: <strong className="text-sky-700 text-xs">{formatINR(finalCustomerPrice)}</strong></span>
                      <span>Discount: <strong className="text-amber-700 text-xs">{formatINR(quoteForm.customer_discount)}</strong></span>
                      <span>Expected Payout: <strong className="text-emerald-700 text-xs">{formatINR(quoteForm.expected_payout)}</strong></span>
                      <span>Est. Net Profit: <strong className="text-indigo-700 text-xs">{formatINR(liveComputedMargin)}</strong></span>
                    </div>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs"
                    >
                      {editingQuoteId ? 'Update Quote' : '+ Save Quote'}
                    </button>
                  </div>
                </form>
                  );
                })()}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Reference Image 1: Brixi-Style 3-Column Insurance Advisor Workspace Modal */}
      {workspaceClient && (() => {
        const wc = clientsById.get(workspaceClient.id) || workspaceClient;
        const wFu = followupsByClient.get(wc.id) || [];
        const wQt = quotesByClient.get(wc.id) || [];
        const pd = (wc.policy_done_data || {}) as Record<string, unknown>;
        const exp = computeExpiryAlertStatus(wc.previous_expiry_date);
        const wDaysLeft = (() => {
          const ts = parseExpiryTs(wc.previous_expiry_date);
          return ts === null ? null : Math.round((ts - todayUtcTs) / 86400000);
        })();
        const waUrl = buildWaHref(wc.mobile_number, buildRenewalWaMessage(wc, wDaysLeft ?? 30));
        const parsedQ = wQt.map((q) => ({ q, m: parseQuoteMeta(q.notes, wc.assigned_staff_name || '') }));
        const bestQ = parsedQ.length > 0
          ? parsedQ.reduce((a, b) => (b.q.total_premium > 0 && (a.q.total_premium <= 0 || b.q.total_premium < a.q.total_premium) ? b : a), parsedQ[0])
          : null;
        const maxPayout = parsedQ.reduce((mx, cur) => Math.max(mx, cur.m.expected_payout || 0), 0);

        const docItems = [
          { label: 'RC Copy', done: Boolean(pd.rc_url || wc.rc_collected) },
          { label: 'Previous Policy', done: Boolean(pd.prev_policy_url || wc.last_policy_collected) },
          { label: 'Aadhaar Front', done: Boolean(pd.aadhaar_front_url) },
          { label: 'Aadhaar Back', done: Boolean(pd.aadhaar_back_url) },
          { label: 'PAN Card', done: Boolean(pd.pan_url) },
          { label: 'Issued Policy PDF', done: Boolean(pd.policy_url) },
        ];
        const docsDone = docItems.filter((d) => d.done).length;

        const timelineItems = [
          ...wFu.map((f) => ({
            id: `fu-${f.id}`,
            sortKey: String(f.followup_date || ''),
            date: f.followup_date,
            title: `FU ${f.followup_number} — ${f.response}`,
            detail: f.remarks || `Call logged by ${f.staff_name || wc.assigned_staff_name || 'Team'}`,
            dotCls: f.response === 'Interested' ? 'bg-emerald-500' : f.response === 'Call Later' ? 'bg-amber-500' : 'bg-blue-500',
          })),
          ...parsedQ.map(({ q, m }, idx) => ({
            id: `qt-${q.id}`,
            sortKey: String(q.created_at || wc.previous_expiry_date || ''),
            date: `Quote #${idx + 1}`,
            title: `${q.insurer_company || q.platform_name || 'Quote'} — ${formatINR(Math.max(0, q.total_premium - q.customer_discount))}`,
            detail: `${m.provider_name ? `Provider: ${m.provider_name} · ` : ''}Payout: ${formatINR(m.expected_payout)} · Margin: ${formatINR(q.our_margin)}`,
            dotCls: 'bg-violet-500',
          })),
        ].sort((a, b) => b.sortKey.localeCompare(a.sortKey));

        const score = wc.status === 'Policy Done' ? 100 : wc.status === 'Payment Pending' ? 92 : wc.status === 'Quote Sent' ? 84 : wc.status === 'Interested' ? 76 : exp.urgent ? 68 : 50;
        const scoreLabel = score >= 85 ? 'Very High' : score >= 65 ? 'High' : 'Medium';

        return (
          <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
            <div className="bg-[#F6F8FC] rounded-2xl max-w-6xl w-full max-h-[94vh] overflow-y-auto shadow-2xl border border-slate-200 p-3 sm:p-4 space-y-3 text-xs">
              {/* Header Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200/90 rounded-2xl px-4 py-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-xl bg-[#3B2B96] text-white font-black text-xs flex items-center justify-center">
                    UT
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 leading-tight">
                      Insurance Advisor Workspace — {formatTitleCase(wc.customer_name)}
                    </h3>
                    <p className="text-[10px] text-slate-500">
                      {wc.vehicle_number} · {classifyVehicleCategory(wc)} · {wc.previous_expiry_date ? formatWaDate(wc.previous_expiry_date) : 'No Expiry Set'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeWorkspace}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 font-bold text-slate-700 cursor-pointer"
                >
                  Close
                </button>
              </div>

              {/* Top 5 KPI Strip (Matches Reference Image 1) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {[
                  { label: 'Follow-ups', val: `${wFu.length}/5`, sub: wFu.length > 0 ? wFu[wFu.length - 1].response : 'Pending', iconBg: 'bg-emerald-100 text-emerald-700', sym: '📞' },
                  { label: 'Quotes Given', val: String(wQt.length), sub: wQt.length > 0 ? 'Compared' : 'Not Sent', iconBg: 'bg-blue-100 text-blue-700', sym: '🧾' },
                  { label: 'Best Quote', val: bestQ ? formatINR(Math.max(0, bestQ.q.total_premium - bestQ.q.customer_discount)) : '—', sub: bestQ?.q.insurer_company || bestQ?.q.platform_name || 'Add quote', iconBg: 'bg-amber-100 text-amber-700', sym: '💰' },
                  { label: 'Expected Payout', val: maxPayout > 0 ? formatINR(maxPayout) : '—', sub: wc.status === 'Policy Done' ? 'Policy Issued' : 'On issuance', iconBg: 'bg-rose-100 text-rose-700', sym: '₹' },
                  { label: 'Docs Complete', val: `${docsDone}/6`, sub: docsDone === 6 ? 'Verified' : `${6 - docsDone} Pending`, iconBg: 'bg-violet-100 text-violet-700', sym: '📄' },
                ].map((k) => (
                  <div key={k.label} className="bg-white border border-slate-200/80 rounded-2xl p-3 flex items-center gap-2.5 shadow-xs">
                    <div className={`h-9 w-9 rounded-full flex items-center justify-center text-sm font-black shrink-0 ${k.iconBg}`}>
                      {k.sym}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold text-slate-500 truncate">{k.label}</p>
                      <p className="text-base font-black text-slate-900 leading-tight truncate">{k.val}</p>
                      <p className="text-[9px] font-semibold text-emerald-600 truncate">{k.sub}</p>
                    </div>
                  </div>
                ))}
              </div>

              {/* 3-Column Advisor Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)_280px] gap-3">
                {/* Left Column: Quick Channels */}
                <div className="bg-white border border-slate-200/80 rounded-2xl p-3 space-y-2.5 shadow-xs">
                  <h4 className="text-xs font-extrabold text-slate-800">Action Channels</h4>
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-start gap-2.5 p-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/50 hover:bg-emerald-50 transition"
                  >
                    <span className="h-8 w-8 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                      <MessageCircle className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-extrabold text-slate-800">WhatsApp</p>
                      <p className="text-[10px] text-slate-500">Send renewal advisory</p>
                      <span className="inline-block mt-1 px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-700 text-[9px] font-bold">Ready</span>
                    </div>
                  </a>
                  <a
                    href={`tel:${wc.mobile_number}`}
                    className="flex items-start gap-2.5 p-2.5 rounded-xl border border-blue-200/80 bg-blue-50/50 hover:bg-blue-50 transition"
                  >
                    <span className="h-8 w-8 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                      <Phone className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-extrabold text-slate-800">Phone Call</p>
                      <p className="text-[10px] text-slate-500">{wc.mobile_number}</p>
                      <span className="inline-block mt-1 px-1.5 py-0.2 rounded bg-blue-100 text-blue-700 text-[9px] font-bold">Click-to-Call</span>
                    </div>
                  </a>
                  <button
                    type="button"
                    onClick={() => openQuoteModal(wc)}
                    className="w-full text-left flex items-start gap-2.5 p-2.5 rounded-xl border border-violet-200/80 bg-violet-50/50 hover:bg-violet-50 transition cursor-pointer"
                  >
                    <span className="h-8 w-8 rounded-full bg-violet-600 text-white flex items-center justify-center shrink-0">
                      <BadgePercent className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-extrabold text-slate-800">Quotes &amp; Margin</p>
                      <p className="text-[10px] text-slate-500">{wQt.length} quote(s) saved</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => openPolicyModal(wc)}
                    className="w-full text-left flex items-start gap-2.5 p-2.5 rounded-xl border border-amber-200/80 bg-amber-50/50 hover:bg-amber-50 transition cursor-pointer"
                  >
                    <span className="h-8 w-8 rounded-full bg-amber-500 text-white flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-extrabold text-slate-800">Policy &amp; Payout</p>
                      <p className="text-[10px] text-slate-500">Issue or track settlement</p>
                    </div>
                  </button>
                </div>

                {/* Center Column: Profile + Advisor + Documents Checklist */}
                <div className="space-y-3 min-w-0">
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-12 w-12 rounded-full bg-indigo-100 border border-indigo-200 text-indigo-800 font-black text-base flex items-center justify-center shrink-0">
                          {getInitials(wc.customer_name)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h4 className="text-base font-extrabold text-slate-900">{formatTitleCase(wc.customer_name)}</h4>
                            <span className="px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[9px] font-bold">
                              {wc.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {wc.mobile_number} · <span className="font-mono font-bold text-slate-700">{wc.vehicle_number}</span>
                          </p>
                        </div>
                      </div>
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-center">
                        <p className="text-[9px] font-bold text-emerald-700">Intent Score</p>
                        <p className="text-xl font-black text-emerald-700 leading-none">{score}</p>
                        <p className="text-[9px] font-semibold text-emerald-600">{scoreLabel}</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 text-[11px]">
                      <div>
                        <p className="text-[10px] text-slate-400 font-semibold">Vehicle &amp; Fuel</p>
                        <p className="font-bold text-slate-800">{[wc.brand, wc.model].filter(Boolean).join(' ') || classifyVehicleCategory(wc)} {wc.fuel_type ? `· ${wc.fuel_type}` : ''}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400 font-semibold">Previous Insurer</p>
                        <p className="font-bold text-slate-800">{wc.last_policy_company || '—'}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400 font-semibold">Expiry Date</p>
                        <p className={`font-bold ${exp.urgent ? 'text-rose-700' : 'text-emerald-700'}`}>
                          {wc.previous_expiry_date ? `${formatWaDate(wc.previous_expiry_date)} (${exp.label})` : 'Missing — Verify'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400 font-semibold">Assigned Advisor</p>
                        <p className="font-bold text-slate-800">{wc.assigned_staff_name || 'Unassigned'}</p>
                      </div>
                    </div>
                  </div>

                  {/* Documents & Compliance Checklist */}
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-extrabold text-slate-900">Documents &amp; Compliance</h4>
                      <span className="text-[10px] font-bold text-slate-500">{docsDone} of 6 Completed</span>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {docItems.map((doc) => (
                        <div key={doc.label} className="py-1.5 flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-slate-700">{doc.label}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            doc.done ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                          }`}>
                            {doc.done ? 'Verified ✓' : 'Pending'}
                          </span>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => openDocsModal(wc)}
                      className="text-[11px] font-extrabold text-blue-700 hover:underline cursor-pointer"
                    >
                      Upload / View Documents →
                    </button>
                  </div>
                </div>

                {/* Right Column: Conversation & Call Timeline + Next Best Action */}
                <div className="space-y-3 min-w-0">
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-3.5 shadow-xs space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-extrabold text-slate-900">Conversation Timeline</h4>
                      <button
                        type="button"
                        onClick={() => setActiveClient(wc)}
                        className="text-[10px] font-bold text-blue-700 hover:underline cursor-pointer"
                      >
                        + Log Call
                      </button>
                    </div>
                    <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                      {timelineItems.length === 0 ? (
                        <p className="text-[11px] text-slate-400 py-4 text-center">No calls or quotes logged yet.</p>
                      ) : (
                        timelineItems.map((t) => (
                          <div key={t.id} className="flex items-start gap-2">
                            <span className={`mt-1 h-2.5 w-2.5 rounded-full shrink-0 ${t.dotCls}`} />
                            <div className="min-w-0">
                              <p className="text-[9px] font-bold text-slate-400">{t.date}</p>
                              <p className="text-[11px] font-extrabold text-slate-800 leading-tight">{t.title}</p>
                              <p className="text-[10px] text-slate-500 break-words">{t.detail}</p>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200/80 rounded-2xl p-3.5 shadow-xs space-y-2">
                    <h4 className="text-xs font-extrabold text-slate-900">Next Best Action</h4>
                    <p className="text-[10px] text-slate-500">
                      {wc.status === 'Policy Done'
                        ? 'Policy completed — track payout settlement.'
                        : exp.urgent
                          ? 'Urgent expiry window — share quote & confirm payment today.'
                          : 'Schedule follow-up reminder before renewal date.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveClient(wc)}
                      className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs cursor-pointer"
                    >
                      Schedule Follow-up / Call
                    </button>
                  </div>
                </div>
              </div>

              {/* Bottom 4-Step Follow-up & Renewal Automation Strip */}
              <div className="bg-white border border-slate-200/80 rounded-2xl p-3.5 shadow-xs space-y-2">
                <h4 className="text-xs font-extrabold text-slate-900">Follow-up &amp; Renewal Automation</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-[11px]">
                  {[
                    { step: '1. Quote Follow-up', desc: wFu.length > 0 ? `${wFu.length} call(s) logged` : 'No follow-up logged yet', status: wFu.length > 0 ? 'Logged' : 'Not Started', cls: wFu.length > 0 ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-50 text-slate-600 border-slate-200' },
                    { step: '2. Multi-Insurer Quotes', desc: wQt.length > 0 ? `${wQt.length} saved quote(s)` : 'No quotes added yet', status: wQt.length > 0 ? 'Saved' : 'Pending', cls: wQt.length > 0 ? 'bg-violet-50 text-violet-700 border-violet-200' : 'bg-slate-50 text-slate-600 border-slate-200' },
                    { step: '3. Advisor Call', desc: wc.assigned_staff_name || 'Unassigned', status: wc.status === 'Interested' || wc.status === 'Quote Sent' ? wc.status : 'Pending', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
                    { step: '4. Policy Renewal', desc: wc.previous_expiry_date ? formatWaDate(wc.previous_expiry_date) : 'Expiry not set', status: wc.status === 'Policy Done' ? 'Issued' : wc.reminder_active ? 'Reminder On' : 'Manual', cls: wc.status === 'Policy Done' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200' },
                  ].map((s) => (
                    <div key={s.step} className="rounded-xl border border-slate-200 p-2.5 flex items-start justify-between gap-2 bg-slate-50/40">
                      <div className="min-w-0">
                        <p className="font-extrabold text-slate-800 truncate">{s.step}</p>
                        <p className="text-[10px] text-slate-500 truncate">{s.desc}</p>
                      </div>
                      <span className={`shrink-0 px-2 py-0.5 rounded-full border text-[9px] font-bold ${s.cls}`}>
                        {s.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { INDIAN_VEHICLE_BRANDS, INDIAN_STATE_RTO_PREFIXES, VEHICLE_BRAND_COLORS } from '@/lib/data/vehicle-catalog';
import DocumentUploadBox from '@/components/admin/DocumentUploadBox';
import ModernDatePicker from '@/components/admin/ModernDatePicker';
import SearchableSelect from '@/components/admin/SearchableSelect';
import { inferVehicleCategory, resolveVehicleCategoryImage } from '@/lib/data/vehicle-category-images';

interface FleetClientProps {
  initialFleet: any[];
  variants: any[];
  vendors: any[];
  drivers: any[];
}

function getDocAlert(docs: any[]): { label: string; tone: 'red' | 'amber' | 'green' } {
  const withExpiry = (docs || []).filter((d) => d.expiry_date);
  if (withExpiry.length === 0) return { label: 'No Expiry Set', tone: 'amber' };
  const now = Date.now();
  let expired = false;
  let expiringSoon = false;
  for (const d of withExpiry) {
    const diffDays = (new Date(d.expiry_date).getTime() - now) / 86400000;
    if (diffDays < 0) expired = true;
    else if (diffDays <= 30) expiringSoon = true;
  }
  if (expired) return { label: 'Expired Doc', tone: 'red' };
  if (expiringSoon) return { label: 'Expiring <=30d', tone: 'amber' };
  return { label: 'Docs Valid', tone: 'green' };
}

export default function FleetClient({ initialFleet, variants, vendors, drivers }: FleetClientProps) {
  const router = useRouter();
  const [fleet, setFleet] = useState<any[]>(initialFleet);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [ownershipFilter, setOwnershipFilter] = useState('all');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [vehicleSection, setVehicleSection] = useState<'basic' | 'legal' | 'ownership' | 'insurance' | 'fitness' | 'ops'>('basic');
  const [editing, setEditing] = useState<any | null>(null);
  const [variantId, setVariantId] = useState(variants[0]?.id || '');
  const [selectedBrand, setSelectedBrand] = useState('Maruti Suzuki');
  const [selectedModel, setSelectedModel] = useState('Dzire');
  const [fuelType, setFuelType] = useState('');
  const [regStateCode, setRegStateCode] = useState('');
  const [regRtoCode, setRegRtoCode] = useState('');
  const [regSeries, setRegSeries] = useState('');
  const [regFourDigits, setRegFourDigits] = useState('');
  const [showRegBuilder, setShowRegBuilder] = useState(true);
  const [yearPickerOpen, setYearPickerOpen] = useState(false);
  const [customVendorName, setCustomVendorName] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [chassisNumber, setChassisNumber] = useState('');
  const [engineNumber, setEngineNumber] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [defaultDriverId, setDefaultDriverId] = useState('');
  const [status, setStatus] = useState('available');
  const [isActive, setIsActive] = useState(true);
  const [regType, setRegType] = useState<'commercial' | 'private'>('commercial');
  const [permitCategory, setPermitCategory] = useState('All India Tourist Permit');
  const [vehicleColor, setVehicleColor] = useState('White');
  const [mfgYear, setMfgYear] = useState('');
  const [insuranceProvider, setInsuranceProvider] = useState('');
  const [insurancePolicyNo, setInsurancePolicyNo] = useState('');
  const [insuranceExpiry, setInsuranceExpiry] = useState('');
  const [pucExpiry, setPucExpiry] = useState('');
  const [fitnessExpiry, setFitnessExpiry] = useState('');
  const [permitExpiry, setPermitExpiry] = useState('');
  const [insFileName, setInsFileName] = useState('');
  const [permitFileName, setPermitFileName] = useState('');
  const [fitnessFileName, setFitnessFileName] = useState('');
  const [insFileUrl, setInsFileUrl] = useState('');
  const [permitFileUrl, setPermitFileUrl] = useState('');
  const [fitnessFileUrl, setFitnessFileUrl] = useState('');
  const [rcFrontFileName, setRcFrontFileName] = useState('');
  const [rcBackFileName, setRcBackFileName] = useState('');
  const [rcFrontFileUrl, setRcFrontFileUrl] = useState('');
  const [rcBackFileUrl, setRcBackFileUrl] = useState('');
  const [vehFrontPhotoName, setVehFrontPhotoName] = useState('');
  const [vehBackPhotoName, setVehBackPhotoName] = useState('');
  const [vehFrontPhotoUrl, setVehFrontPhotoUrl] = useState('');
  const [vehBackPhotoUrl, setVehBackPhotoUrl] = useState('');

  const [docModalVehicle, setDocModalVehicle] = useState<any | null>(null);
  const [docType, setDocType] = useState('INSURANCE');
  const [docUrl, setDocUrl] = useState('');
  const [docExpiry, setDocExpiry] = useState('');
  const [docVerified, setDocVerified] = useState(true);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return fleet.filter((item) => {
      const reg = (item.registration_number || 'unassigned').toLowerCase();
      const brand = (item.vehicle_variants?.vehicle_models?.brand_name || '').toLowerCase();
      const model = (item.vehicle_variants?.vehicle_models?.model_name || '').toLowerCase();
      const vendorName = (item.vendors?.company_name || 'company owned').toLowerCase();
      const matchesSearch = !q || reg.includes(q) || brand.includes(q) || model.includes(q) || vendorName.includes(q);
      const matchesStatus = statusFilter === 'all' || item.status === statusFilter;
      const matchesOwner =
        ownershipFilter === 'all' ||
        (ownershipFilter === 'company' && !item.vendor_id) ||
        (ownershipFilter === 'vendor' && Boolean(item.vendor_id));
      return matchesSearch && matchesStatus && matchesOwner;
    });
  }, [fleet, searchTerm, statusFilter, ownershipFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const openCreate = () => {
    setEditing(null);
    setVehicleSection('basic');
    setShowRegBuilder(true);
    setSelectedBrand('Maruti Suzuki');
    setSelectedModel('Dzire');
    setFuelType('');
    setVariantId(variants[0]?.id || '');
    setRegistrationNumber('');
    setChassisNumber('');
    setVendorId('');
    setCustomVendorName('');
    setDefaultDriverId('');
    setStatus('available');
    setIsActive(true);
    setInsuranceExpiry('');
    setPermitExpiry('');
    setFitnessExpiry('');
    setInsFileName('');
    setPermitFileName('');
    setFitnessFileName('');
    setInsFileUrl('');
    setPermitFileUrl('');
    setFitnessFileUrl('');
    setRcFrontFileName('');
    setRcBackFileName('');
    setRcFrontFileUrl('');
    setRcBackFileUrl('');
    setVehFrontPhotoName('');
    setVehBackPhotoName('');
    setVehFrontPhotoUrl('');
    setVehBackPhotoUrl('');
    setFitnessFileUrl('');
    setErrorMsg(null);
    setIsModalOpen(true);
  };

  const openEdit = (v: any) => {
    setEditing(v);
    setVehicleSection('basic');
    const savedBrand = v.vehicle_variants?.vehicle_models?.brand_name || 'Maruti Suzuki';
    const savedModel = v.vehicle_variants?.vehicle_models?.model_name || (INDIAN_VEHICLE_BRANDS[savedBrand]?.[0] || 'Dzire');
    setSelectedBrand(savedBrand);
    setSelectedModel(savedModel);
    setFuelType(String(v.vehicle_variants?.fuel_type || ''));
    setVariantId(v.variant_id || variants[0]?.id || '');
    setRegistrationNumber(v.registration_number || '');
    setShowRegBuilder(!v.registration_number);
    setChassisNumber(v.chassis_number || '');
    setVendorId(v.vendor_id || '');
    setCustomVendorName('');
    setDefaultDriverId(v.default_driver_id || '');
    setStatus(v.status || 'available');
    setIsActive(v.is_active !== false);
    const docs: any[] = Array.isArray(v.vehicle_documents) ? v.vehicle_documents : [];
    const findDoc = (t: string) => docs.find((d) => String(d.document_type || '').toUpperCase() === t);
    const insDoc = findDoc('INSURANCE');
    const permitDoc = findDoc('PERMIT');
    const fitDoc = findDoc('FITNESS');
    const rcFrontDoc = findDoc('RC_FRONT') || findDoc('RC');
    const rcBackDoc = findDoc('RC_BACK');
    const vehFrontDoc = findDoc('VEHICLE_PHOTO_FRONT');
    const vehBackDoc = findDoc('VEHICLE_PHOTO_BACK');
    setInsuranceExpiry(insDoc?.expiry_date ? String(insDoc.expiry_date).slice(0, 10) : '');
    setPermitExpiry(permitDoc?.expiry_date ? String(permitDoc.expiry_date).slice(0, 10) : '');
    setFitnessExpiry(fitDoc?.expiry_date ? String(fitDoc.expiry_date).slice(0, 10) : '');
    const isHttp = (u?: string) => Boolean(u && /^https?:\/\//i.test(u));
    setInsFileUrl(isHttp(insDoc?.file_url) ? insDoc.file_url : '');
    setPermitFileUrl(isHttp(permitDoc?.file_url) ? permitDoc.file_url : '');
    setFitnessFileUrl(isHttp(fitDoc?.file_url) ? fitDoc.file_url : '');
    setRcFrontFileUrl(isHttp(rcFrontDoc?.file_url) ? rcFrontDoc.file_url : '');
    setRcBackFileUrl(isHttp(rcBackDoc?.file_url) ? rcBackDoc.file_url : '');
    setVehFrontPhotoUrl(isHttp(vehFrontDoc?.file_url) ? vehFrontDoc.file_url : '');
    setVehBackPhotoUrl(isHttp(vehBackDoc?.file_url) ? vehBackDoc.file_url : '');
    setInsFileName(insDoc?.file_url || '');
    setPermitFileName(permitDoc?.file_url || '');
    setFitnessFileName(fitDoc?.file_url || '');
    setRcFrontFileName(rcFrontDoc?.file_url || '');
    setRcBackFileName(rcBackDoc?.file_url || '');
    setVehFrontPhotoName(vehFrontDoc?.file_url || '');
    setVehBackPhotoName(vehBackDoc?.file_url || '');
    setErrorMsg(null);
    setIsModalOpen(true);
  };

  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const safeVendorId = vendorId && vendorId !== 'other_vendor' ? vendorId : null;
      const uploaded_docs = [
        insFileUrl ? { document_type: 'INSURANCE', file_url: insFileUrl, expiry_date: insuranceExpiry || null } : null,
        permitFileUrl ? { document_type: 'PERMIT', file_url: permitFileUrl, expiry_date: permitExpiry || null } : null,
        fitnessFileUrl ? { document_type: 'FITNESS', file_url: fitnessFileUrl, expiry_date: fitnessExpiry || null } : null,
        rcFrontFileUrl ? { document_type: 'RC_FRONT', file_url: rcFrontFileUrl, expiry_date: null } : null,
        rcBackFileUrl ? { document_type: 'RC_BACK', file_url: rcBackFileUrl, expiry_date: null } : null,
        vehFrontPhotoUrl ? { document_type: 'VEHICLE_PHOTO_FRONT', file_url: vehFrontPhotoUrl, expiry_date: null } : null,
        vehBackPhotoUrl ? { document_type: 'VEHICLE_PHOTO_BACK', file_url: vehBackPhotoUrl, expiry_date: null } : null,
      ].filter(Boolean);
      const res = await fetch('/api/admin/fleet', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editing?.id,
          variant_id: variantId,
          brand_name: selectedBrand.trim(),
          model_name: selectedModel.trim(),
          fuel_type: fuelType.trim() || undefined,
          registration_number: registrationNumber.trim() || null,
          chassis_number: chassisNumber.trim() || null,
          vendor_id: safeVendorId,
          default_driver_id: defaultDriverId || null,
          status,
          is_active: isActive,
          uploaded_docs,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Save failed');
      }
      if (editing) {
        setFleet((prev) => prev.map((f) => (f.id === json.vehicle.id ? json.vehicle : f)));
      } else {
        setFleet((prev) => [json.vehicle, ...prev]);
      }
      setIsModalOpen(false);
      router.refresh();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docModalVehicle) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/fleet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_document',
          fleet_id: docModalVehicle.id,
          document_type: docType,
          file_url: docUrl.trim() || `doc://${docType.toLowerCase()}`,
          expiry_date: docExpiry || null,
          is_verified: docVerified,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Failed to add document');
      setFleet((prev) =>
        prev.map((f) =>
          f.id === docModalVehicle.id
            ? { ...f, vehicle_documents: [...(f.vehicle_documents || []), json.document] }
            : f
        )
      );
      setDocModalVehicle(null);
      setDocUrl('');
      setDocExpiry('');
      router.refresh();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const getVehiclePreviewImage = (model: string) => {
    const m = model.toLowerCase();
    if (m.includes('crysta')) return '/fleet-brand/Innova Crysta.webp';
    if (m.includes('hycross') || m.includes('innova')) return '/fleet-brand/Innova Hycross.webp';
    if (m.includes('ertiga') || m.includes('xl6') || m.includes('carens') || m.includes('rumion') || m.includes('marazzo')) return '/fleet-brand/Ertiga.webp';
    if (m.includes('etios')) return '/fleet-brand/Etios.webp';
    if (m.includes('tempo')) return '/fleet-brand/Tempo Traveller.webp';
    if (m.includes('urbania')) return '/fleet-brand/Urbania.webp';
    if (m.includes('volvo') || m.includes('bus')) return '/fleet-brand/Bus.webp';
    if (m.includes('swift') || m.includes('wagonr') || m.includes('alto') || m.includes('baleno') || m.includes('celerio') || m.includes('i10') || m.includes('i20') || m.includes('tiago') || m.includes('altroz')) return '/fleet-brand/Hatchback.webp';
    return '/fleet-brand/dzire-transparent.webp';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Fleet Management</h1>
          <p className="text-sm text-slate-500">
            Vehicles, registration, category, company/vendor ownership, and insurance/permit expiry tracking.
          </p>
        </div>
        <button
          onClick={openCreate}
          className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold shadow-xs"
        >
          + Add Vehicle
        </button>
      </div>

      <div className="grid grid-cols-4 gap-1.5 sm:gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-2 sm:p-4 text-center sm:text-left shadow-2xs">
          <p className="text-[9px] sm:text-xs font-extrabold uppercase text-slate-400 truncate">Total</p>
          <p className="text-base sm:text-2xl font-black text-slate-900 mt-0.5 leading-tight">{fleet.length}</p>
        </div>
        <div className="bg-white border border-emerald-200 rounded-xl p-2 sm:p-4 text-center sm:text-left shadow-2xs">
          <p className="text-[9px] sm:text-xs font-extrabold uppercase text-emerald-600 truncate">Available</p>
          <p className="text-base sm:text-2xl font-black text-emerald-700 mt-0.5 leading-tight">
            {fleet.filter((f) => f.status === 'available').length}
          </p>
        </div>
        <div className="bg-white border border-blue-200 rounded-xl p-2 sm:p-4 text-center sm:text-left shadow-2xs">
          <p className="text-[9px] sm:text-xs font-extrabold uppercase text-blue-600 truncate">Vendor</p>
          <p className="text-base sm:text-2xl font-black text-blue-700 mt-0.5 leading-tight">
            {fleet.filter((f) => Boolean(f.vendor_id)).length}
          </p>
        </div>
        <div className="bg-white border border-amber-200 rounded-xl p-2 sm:p-4 text-center sm:text-left shadow-2xs">
          <p className="text-[9px] sm:text-xs font-extrabold uppercase text-amber-600 truncate">Alerts</p>
          <p className="text-base sm:text-2xl font-black text-amber-700 mt-0.5 leading-tight">
            {fleet.filter((f) => getDocAlert(f.vehicle_documents).tone !== 'green').length}
          </p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-3 items-center">
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value);
            setPage(1);
          }}
          placeholder="Search registration, model, or vendor..."
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-full sm:w-72"
        />
        <select
          value={ownershipFilter}
          onChange={(e) => {
            setOwnershipFilter(e.target.value);
            setPage(1);
          }}
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
        >
          <option value="all">All Ownership</option>
          <option value="company">Company Owned</option>
          <option value="vendor">Vendor Owned</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
        >
          <option value="all">All Statuses</option>
          <option value="available">Available</option>
          <option value="booked">Booked</option>
          <option value="on_trip">On Trip</option>
          <option value="maintenance">Maintenance</option>
          <option value="blocked">Blocked</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      {/* Mobile & Tablet Booking-Style Vehicle Cards (<1280px) */}
      <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3.5 items-stretch">
        {paginated.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-sm text-slate-500">
            No vehicles match the current filters.
          </div>
        ) : (
          paginated.map((v) => {
            const model = v.vehicle_variants?.vehicle_models;
            const alert = getDocAlert(v.vehicle_documents);
            const frontDoc = (v.vehicle_documents || []).find((d: any) => String(d.document_type || '').toUpperCase() === 'VEHICLE_PHOTO_FRONT');
            const rawName = `${model?.brand_name || ''} ${model?.model_name || ''}`.trim() || v.vehicle_variants?.variant_name || '';
            const cleanName = /testbrand|testmodel|testvar|mxcwezhd/i.test(rawName) ? '—' : (rawName || '—');
            const trueCategory = inferVehicleCategory(model?.brand_name, model?.model_name, v.vehicle_variants?.variant_name, model?.vehicle_categories?.name || 'Sedan');
            const fallbackImg = resolveVehicleCategoryImage(trueCategory).image;
            const thumbSrc = frontDoc?.file_url && /^https?:\/\//i.test(frontDoc.file_url) ? frontDoc.file_url : fallbackImg;
            const fuelLbl = String(v.vehicle_variants?.fuel_type || '').trim();
            return (
              <div key={`mf-${v.id}`} className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-2xs space-y-2.5">
                {/* Header: Vehicle Photo LEFT + Heavy Bold Reg No. + Status Badge */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-14 h-10 rounded-xl bg-slate-50 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center shadow-2xs">
                      <img src={thumbSrc} alt={v.registration_number || 'Vehicle'} className={frontDoc ? 'w-full h-full object-cover' : 'h-7 w-12 object-contain'} loading="lazy" />
                    </div>
                    <div className="min-w-0">
                      <Link href={`/admin/fleet/${v.id}`} className="text-base font-extrabold tracking-tight text-blue-800 hover:underline block truncate" style={{ fontWeight: 900 }}>
                        {v.registration_number || 'Pending Reg'}
                      </Link>
                      <div className="text-[11px] font-extrabold text-slate-700 truncate">{cleanName}</div>
                    </div>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-[10.5px] font-black uppercase shrink-0 border whitespace-nowrap ${
                    v.status === 'available'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                      : v.status === 'maintenance' || v.status === 'blocked'
                        ? 'bg-rose-50 text-rose-700 border-rose-300'
                        : 'bg-blue-50 text-blue-800 border-blue-200'
                  }`}>
                    {String(v.status || 'available').replace(/_/g, ' ')}
                  </span>
                </div>

                {/* Middle Box: Fuel + Category + Ownership + Doc Status */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-slate-50 to-blue-50/40 border border-slate-200/80 rounded-xl p-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {fuelLbl && (
                      <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-black uppercase whitespace-nowrap">
                        {fuelLbl}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-extrabold uppercase whitespace-nowrap">
                      {trueCategory}
                    </span>
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold whitespace-nowrap border ${
                      v.vendors ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    }`}>
                      {v.vendors ? `Vendor: ${v.vendors.company_name}` : 'Company Owned'}
                    </span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-black whitespace-nowrap ${
                    alert.tone === 'red'
                      ? 'bg-red-100 text-red-700'
                      : alert.tone === 'amber'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-emerald-100 text-emerald-800'
                  }`}>
                    {alert.label} ({v.vehicle_documents?.length || 0})
                  </span>
                </div>

                {/* Driver Box */}
                <div className="bg-slate-50/90 rounded-xl px-3 py-2 border border-slate-200/70 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-400 block">Assigned Driver</span>
                    <span className="text-sm font-black text-slate-900 block truncate">{v.drivers?.full_name || 'Unassigned'}</span>
                  </div>
                  {v.drivers?.phone && (
                    <a
                      href={`tel:${String(v.drivers.phone).replace(/[^+\d]/g, '')}`}
                      className="text-xs font-extrabold text-blue-700 hover:underline whitespace-nowrap tracking-wide shrink-0"
                      style={{ fontWeight: 800 }}
                    >
                      {v.drivers.phone}
                    </a>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDocModalVehicle(v);
                      setErrorMsg(null);
                    }}
                    className="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-xs font-extrabold cursor-pointer shrink-0"
                  >
                    + Doc
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(v)}
                    className="flex-1 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold cursor-pointer shadow-2xs"
                  >
                    Edit
                  </button>
                  <Link
                    href={`/admin/fleet/${v.id}`}
                    className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold text-center shadow-2xs"
                  >
                    Details
                  </Link>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden mt-3">
        <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span>
            Showing {paginated.length} of {filtered.length} vehicles
          </span>
          <div className="flex gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1 border border-slate-300 rounded disabled:opacity-40"
            >
              Prev
            </button>
            <span className="px-2 py-1 font-semibold">
              Page {page} / {totalPages}
            </span>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1 border border-slate-300 rounded disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <form onSubmit={handleSaveVehicle} className="bg-gradient-to-b from-slate-50 to-white rounded-3xl border border-slate-200/90 max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-[0_24px_60px_-15px_rgba(15,23,42,0.38)] overflow-x-hidden">
            <div className="h-1.5 w-full bg-gradient-to-r from-blue-700 via-indigo-600 to-emerald-500 sticky top-0 z-20" />
            <div className="sticky top-1.5 z-20 bg-white/95 backdrop-blur-md px-6 py-4 flex items-center justify-between border-b border-slate-200">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-emerald-600 text-white flex items-center justify-center font-black text-base shadow-sm">
                  {editing ? '✎' : '+'}
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-black text-slate-900 leading-tight">
                    {editing ? 'Edit Commercial Vehicle' : 'Add Commercial Vehicle'}
                  </h2>
                  <span className="inline-block mt-0.5 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700">
                    {regType === 'commercial' ? 'Commercial Taxi' : 'Pending Commercial Verification'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-600 font-black cursor-pointer transition flex items-center justify-center"
              >
                ✕
              </button>
            </div>
            <div className="p-5 sm:p-6 space-y-4">
            {errorMsg && <p className="text-xs font-semibold text-red-600 bg-red-50 p-2 rounded">{errorMsg}</p>}
            <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2 text-xs">
              {[
                { key: 'basic', label: '1. Basic & Specs' },
                { key: 'legal', label: '2. Registration & Legal' },
                { key: 'ownership', label: '3. Ownership & Vendor' },
                { key: 'insurance', label: '4. Insurance, Permits & Fitness' },
                { key: 'ops', label: '5. Driver & Status' },
              ].map((sec) => (
                <button
                  key={sec.key}
                  type="button"
                  onClick={() => setVehicleSection(sec.key as any)}
                  className={`px-2.5 py-1 rounded-md font-bold ${
                    vehicleSection === sec.key ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {sec.label}
                </button>
              ))}
            </div>
            {vehicleSection === 'basic' && (
              <div className="space-y-3">
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <img
                    src={getVehiclePreviewImage(selectedModel)}
                    alt={`${selectedBrand} ${selectedModel}`}
                    style={{
                      filter: (() => {
                        const c = (vehicleColor || '').toLowerCase();
                        if (c.includes('black') || c.includes('obsidian')) return 'brightness(0.35) contrast(1.25)';
                        if (c.includes('grey') || c.includes('gray') || c.includes('granite')) return 'brightness(0.72) contrast(1.1) saturate(0.2)';
                        if (c.includes('silver')) return 'brightness(0.9) contrast(1.05) saturate(0.15)';
                        if (c.includes('blue') || c.includes('azure') || c.includes('nexa')) return 'sepia(1) hue-rotate(185deg) saturate(2.4) brightness(0.85)';
                        if (c.includes('red') || c.includes('crimson') || c.includes('cherry')) return 'sepia(1) hue-rotate(320deg) saturate(3) brightness(0.85)';
                        if (c.includes('brown') || c.includes('bronze') || c.includes('copper')) return 'sepia(1) hue-rotate(355deg) saturate(1.8) brightness(0.75)';
                        return 'none';
                      })(),
                    }}
                    className="w-24 h-16 object-contain rounded-lg bg-white border border-slate-100 p-1 shrink-0 transition-all"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 truncate">{selectedBrand} {selectedModel}</p>
                    <p className="text-[11px] text-slate-500 truncate">{[fuelType, vehicleColor, mfgYear].filter(Boolean).join(' • ')}</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Manufacturer / Brand *</label>
                    <select
                      value={selectedBrand}
                      onChange={(e) => {
                        const b = e.target.value;
                        setSelectedBrand(b);
                        setSelectedModel((INDIAN_VEHICLE_BRANDS[b] || [])[0] || '');
                      }}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                    >
                      {Object.keys(INDIAN_VEHICLE_BRANDS).map((b) => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                      {selectedBrand && !Object.keys(INDIAN_VEHICLE_BRANDS).includes(selectedBrand) && (
                        <option value={selectedBrand}>{selectedBrand}</option>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Model *</label>
                    <select
                      value={selectedModel}
                      onChange={(e) => setSelectedModel(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                    >
                      {(INDIAN_VEHICLE_BRANDS[selectedBrand] || []).map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                      {selectedModel && !(INDIAN_VEHICLE_BRANDS[selectedBrand] || []).includes(selectedModel) && selectedModel !== 'Other' && (
                        <option value={selectedModel}>{selectedModel}</option>
                      )}
                      <option value="Other">Other / Custom</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Fuel Type *</label>
                    <select
                      required
                      value={fuelType}
                      onChange={(e) => setFuelType(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-semibold bg-white"
                    >
                      <option value="">-- Select Fuel Type --</option>
                      <option value="CNG">CNG</option>
                      <option value="Petrol+CNG">Petrol+CNG</option>
                      <option value="Diesel">Diesel</option>
                      <option value="Petrol">Petrol</option>
                      <option value="Electric">Electric</option>
                      <option value="Hybrid">Hybrid</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-gradient-to-br from-indigo-50 via-white to-emerald-50 border border-indigo-200/80 shadow-xs space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black tracking-wide uppercase text-indigo-800">Registration Number Builder</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-black text-emerald-700 bg-emerald-100/80 border border-emerald-200 px-2.5 py-0.5 rounded-full shadow-2xs">
                        {registrationNumber ||
                          (regStateCode || regRtoCode || regSeries || regFourDigits
                            ? [regStateCode, regRtoCode, regSeries.toUpperCase(), regFourDigits].filter(Boolean).join('-')
                            : 'Enter Vehicle No.')}
                      </span>
                      {editing && registrationNumber && (
                        <button
                          type="button"
                          onClick={() => setShowRegBuilder((s) => !s)}
                          className="text-[11px] font-bold text-indigo-700 hover:underline cursor-pointer"
                        >
                          {showRegBuilder ? 'Hide' : 'Edit Reg. No.'}
                        </button>
                      )}
                    </div>
                  </div>
                  {showRegBuilder && (
                  <div className="grid grid-cols-4 gap-2">
                    <select
                      value={regStateCode}
                      onChange={(e) => {
                        const st = e.target.value;
                        setRegStateCode(st);
                        if (st && regRtoCode && regSeries && regFourDigits.length === 4) {
                          setRegistrationNumber(`${st}-${regRtoCode.padStart(2, '0')}-${regSeries.toUpperCase()}-${regFourDigits}`);
                        }
                      }}
                      className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white"
                    >
                      <option value="">State</option>
                      {INDIAN_STATE_RTO_PREFIXES.map((s) => (
                        <option key={s.code} value={s.code}>{s.state} ({s.code})</option>
                      ))}
                    </select>
                    <input
                      value={regRtoCode}
                      maxLength={2}
                      onChange={(e) => {
                        const rto = e.target.value.replace(/\D/g, '').slice(0, 2);
                        setRegRtoCode(rto);
                        if (regStateCode && rto && regSeries && regFourDigits.length === 4) {
                          setRegistrationNumber(`${regStateCode}-${rto.padStart(2, '0')}-${regSeries.toUpperCase()}-${regFourDigits}`);
                        }
                      }}
                      placeholder="RTO"
                      className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white"
                    />
                    <input
                      value={regSeries}
                      maxLength={3}
                      onChange={(e) => {
                        const ser = e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
                        setRegSeries(ser);
                        if (regStateCode && regRtoCode && ser && regFourDigits.length === 4) {
                          setRegistrationNumber(`${regStateCode}-${regRtoCode.padStart(2, '0')}-${ser}-${regFourDigits}`);
                        }
                      }}
                      placeholder="Series"
                      className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white uppercase"
                    />
                    <input
                      value={regFourDigits}
                      maxLength={4}
                      onChange={(e) => {
                        const num = e.target.value.replace(/\D/g, '').slice(0, 4);
                        setRegFourDigits(num);
                        if (regStateCode && regRtoCode && regSeries && num.length === 4) {
                          setRegistrationNumber(`${regStateCode}-${regRtoCode.padStart(2, '0')}-${regSeries.toUpperCase()}-${num}`);
                        }
                      }}
                      placeholder="Number"
                      className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white"
                    />
                  </div>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Registration Number *</label>
                    <input
                      value={registrationNumber}
                      onChange={(e) => setRegistrationNumber(e.target.value.toUpperCase())}
                      placeholder="DL01AB1234"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Chassis Number</label>
                    <input
                      value={chassisNumber}
                      onChange={(e) => setChassisNumber(e.target.value.toUpperCase())}
                      placeholder="MA3FJEB1S00..."
                      className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm uppercase focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Engine Number</label>
                    <input
                      value={engineNumber}
                      onChange={(e) => setEngineNumber(e.target.value.toUpperCase())}
                      placeholder="K12MN1234567"
                      className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm uppercase focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none"
                    />
                  </div>
                  <div className="relative">
                    <label className="block text-xs font-bold text-slate-600 mb-1">Manufacturing Year</label>
                    <button
                      type="button"
                      onClick={() => setYearPickerOpen((v) => !v)}
                      className="w-full flex items-center justify-between gap-2 border border-slate-300 hover:border-blue-400 rounded-xl px-3 py-2 text-sm bg-white text-left cursor-pointer"
                    >
                      <span className={mfgYear ? 'font-bold text-slate-900 tabular-nums' : 'text-slate-400 text-xs font-semibold'}>
                        {mfgYear || 'Select Year'}
                      </span>
                      <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
                        Year
                      </span>
                    </button>
                    {yearPickerOpen && (
                      <div className="absolute left-0 top-full mt-1.5 z-[120] w-[260px] rounded-2xl border border-slate-200 bg-white shadow-2xl p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black text-slate-900">Select Manufacturing Year</span>
                          <button
                            type="button"
                            onClick={() => setYearPickerOpen(false)}
                            className="text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                          >
                            Close
                          </button>
                        </div>
                        <div className="grid grid-cols-4 gap-1.5 max-h-52 overflow-y-auto pr-0.5">
                          {Array.from({ length: new Date().getFullYear() + 1 - 1995 + 1 }, (_, i) => String(new Date().getFullYear() + 1 - i)).map((yr) => (
                            <button
                              key={yr}
                              type="button"
                              onClick={() => {
                                setMfgYear(yr);
                                setYearPickerOpen(false);
                              }}
                              className={`py-1.5 rounded-lg text-[11px] font-bold tabular-nums transition cursor-pointer ${
                                mfgYear === yr
                                  ? 'bg-blue-600 text-white shadow-xs'
                                  : 'bg-slate-50 text-slate-700 hover:bg-blue-50 hover:text-blue-700'
                              }`}
                            >
                              {yr}
                            </button>
                          ))}
                        </div>
                        {mfgYear && (
                          <div className="pt-1.5 border-t border-slate-100 flex justify-between">
                            <button
                              type="button"
                              onClick={() => {
                                setMfgYear('');
                                setYearPickerOpen(false);
                              }}
                              className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                            >
                              Clear
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Vehicle Colour</label>
                    <select
                      value={vehicleColor}
                      onChange={(e) => setVehicleColor(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                    >
                      {(VEHICLE_BRAND_COLORS[selectedBrand] || VEHICLE_BRAND_COLORS['Other']).map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}
            {vehicleSection === 'legal' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Registration Type</label>
                  <select
                    value={regType}
                    onChange={(e) => setRegType(e.target.value as 'commercial' | 'private')}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="commercial">Commercial / Yellow Plate</option>
                    <option value="private">Private (Requires Commercial Permit)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Permit Category</label>
                  <input
                    value={permitCategory}
                    onChange={(e) => setPermitCategory(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}
            {vehicleSection === 'ownership' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Ownership / Vendor</label>
                  <select
                    value={vendorId}
                    onChange={(e) => setVendorId(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="">Company Owned (Own Fleet)</option>
                    <option value="other_vendor">Other Vendor</option>
                    {vendors.map((vnd) => (
                      <option key={vnd.id} value={vnd.id}>
                        Vendor / Attached: {vnd.company_name}
                      </option>
                    ))}
                  </select>
                </div>
                {vendorId === 'other_vendor' && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                    <p className="text-[11px] font-bold text-amber-900">
                      Other Vendor selected — saved safely without vendor UUID error. You can optionally enter vendor name below.
                    </p>
                    <input
                      value={customVendorName}
                      onChange={(e) => setCustomVendorName(e.target.value)}
                      placeholder="External Vendor Name (optional)"
                      className="w-full border border-amber-300 rounded-lg px-3 py-2 text-sm bg-white"
                    />
                  </div>
                )}
              </div>
            )}
            {vehicleSection === 'insurance' && (
              <div className="space-y-3">
                {/* Row 1: Insurance Details + Upload */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 items-start">
                  <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Insurance Provider</label>
                      <input
                        list="ut-india-insurers"
                        value={insuranceProvider}
                        onChange={(e) => setInsuranceProvider(e.target.value)}
                        placeholder="Search / Select Insurer..."
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                      />
                      <datalist id="ut-india-insurers">
                        {[
                          'ACKO General Insurance',
                          'Bajaj Allianz General Insurance',
                          'Cholamandalam MS General Insurance',
                          'Future Generali India Insurance',
                          'Go Digit General Insurance',
                          'HDFC ERGO General Insurance',
                          'ICICI Lombard General Insurance',
                          'IFFCO Tokio General Insurance',
                          'Kotak Mahindra / Zurich Kotak General Insurance',
                          'Liberty General Insurance',
                          'Magma HDI General Insurance',
                          'National Insurance Company',
                          'New India Assurance',
                          'Oriental Insurance Company',
                          'Raheja QBE General Insurance',
                          'Reliance General Insurance',
                          'Royal Sundaram General Insurance',
                          'SBI General Insurance',
                          'Shriram General Insurance',
                          'Tata AIG General Insurance',
                          'United India Insurance',
                          'Universal Sompo General Insurance',
                          'Zuno (Edelweiss) General Insurance',
                          'Other',
                        ].map((ins) => (
                          <option key={ins} value={ins} />
                        ))}
                      </datalist>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Policy Number</label>
                      <input
                        value={insurancePolicyNo}
                        onChange={(e) => setInsurancePolicyNo(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Insurance Expiry</label>
                      <ModernDatePicker
                        value={insuranceExpiry}
                        onChange={(val) => setInsuranceExpiry(val)}
                        placeholder="Select Insurance Expiry"
                      />
                    </div>
                  </div>
                  <div className="lg:col-span-5 p-2.5 rounded-xl bg-indigo-50/40 border border-indigo-200">
                    <DocumentUploadBox
                      label="Upload Insurance"
                      category="vehicle-insurance"
                      optional={true}
                      initialUrl={insFileUrl}
                      initialPath={insFileName}
                      onUploadComplete={(res) => {
                        setInsFileName(res ? res.storagePath : '');
                        setInsFileUrl(res ? (res.signedUrl || res.url || '') : '');
                      }}
                    />
                  </div>
                </div>

                {/* Row 2: Permit Details + Upload */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 items-start">
                  <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Permit Type</label>
                      <select
                        value={permitCategory}
                        onChange={(e) => setPermitCategory(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                      >
                        <option value="All India Tourist Permit">All India Tourist Permit</option>
                        <option value="National Permit">National Permit</option>
                        <option value="State Permit">State Permit</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Permit Expiry</label>
                      <ModernDatePicker
                        value={permitExpiry}
                        onChange={(val) => setPermitExpiry(val)}
                        placeholder="Select Permit Expiry"
                      />
                    </div>
                  </div>
                  <div className="lg:col-span-5 p-2.5 rounded-xl bg-indigo-50/40 border border-indigo-200">
                    <DocumentUploadBox
                      label="Upload Permit"
                      category="vehicle-permit"
                      optional={true}
                      initialUrl={permitFileUrl}
                      initialPath={permitFileName}
                      onUploadComplete={(res) => {
                        setPermitFileName(res ? res.storagePath : '');
                        setPermitFileUrl(res ? (res.signedUrl || res.url || '') : '');
                      }}
                    />
                  </div>
                </div>

                {/* Row 3: Fitness Details + Upload */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 items-start">
                  <div className="lg:col-span-7">
                    <label className="block text-xs font-bold text-slate-600 mb-1">Fitness Certificate Expiry</label>
                    <ModernDatePicker
                      value={fitnessExpiry}
                      onChange={(val) => setFitnessExpiry(val)}
                      placeholder="Select Fitness Expiry"
                    />
                  </div>
                  <div className="lg:col-span-5 p-2.5 rounded-xl bg-indigo-50/40 border border-indigo-200">
                    <DocumentUploadBox
                      label="Upload Fitness"
                      category="vehicle-fitness"
                      optional={true}
                      initialUrl={fitnessFileUrl}
                      initialPath={fitnessFileName}
                      onUploadComplete={(res) => {
                        setFitnessFileName(res ? res.storagePath : '');
                        setFitnessFileUrl(res ? (res.signedUrl || res.url || '') : '');
                      }}
                    />
                  </div>
                </div>
                {/* Row 4: RC Copy (Front & Back) */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="text-xs font-bold text-slate-700">Registration Certificate (RC) — Front &amp; Back</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-2.5 rounded-xl bg-indigo-50/40 border border-indigo-200">
                      <DocumentUploadBox
                        label="RC Copy — Front"
                        category="vehicle-rc-front"
                        optional={true}
                        initialUrl={rcFrontFileUrl}
                        initialPath={rcFrontFileName}
                        onUploadComplete={(res) => {
                          setRcFrontFileName(res ? res.storagePath : '');
                          setRcFrontFileUrl(res ? (res.signedUrl || res.url || '') : '');
                        }}
                      />
                    </div>
                    <div className="p-2.5 rounded-xl bg-indigo-50/40 border border-indigo-200">
                      <DocumentUploadBox
                        label="RC Copy — Back"
                        category="vehicle-rc-back"
                        optional={true}
                        initialUrl={rcBackFileUrl}
                        initialPath={rcBackFileName}
                        onUploadComplete={(res) => {
                          setRcBackFileName(res ? res.storagePath : '');
                          setRcBackFileUrl(res ? (res.signedUrl || res.url || '') : '');
                        }}
                      />
                    </div>
                  </div>
                </div>
                {/* Row 5: Vehicle Photos (Front & Back) */}
                <div className="p-3 rounded-xl bg-emerald-50/40 border border-emerald-200 space-y-2.5">
                  <div className="text-xs font-bold text-emerald-900">Vehicle Photos — Front &amp; Back (Saved Permanently)</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-2.5 rounded-xl bg-white border border-emerald-200">
                      <DocumentUploadBox
                        label="Vehicle Photo — Front"
                        category="vehicle-photo-front"
                        optional={true}
                        initialUrl={vehFrontPhotoUrl}
                        initialPath={vehFrontPhotoName}
                        onUploadComplete={(res) => {
                          setVehFrontPhotoName(res ? res.storagePath : '');
                          setVehFrontPhotoUrl(res ? (res.signedUrl || res.url || '') : '');
                        }}
                      />
                    </div>
                    <div className="p-2.5 rounded-xl bg-white border border-emerald-200">
                      <DocumentUploadBox
                        label="Vehicle Photo — Back"
                        category="vehicle-photo-back"
                        optional={true}
                        initialUrl={vehBackPhotoUrl}
                        initialPath={vehBackPhotoName}
                        onUploadComplete={(res) => {
                          setVehBackPhotoName(res ? res.storagePath : '');
                          setVehBackPhotoUrl(res ? (res.signedUrl || res.url || '') : '');
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}
            {vehicleSection === 'ops' && (
              <div className="grid grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Assigned Driver (Search Name / Mobile)</label>
                  <SearchableSelect
                    value={defaultDriverId}
                    onChange={(val) => setDefaultDriverId(val)}
                    placeholder="Search driver name or mobile..."
                    options={drivers.map((drv) => ({
                      value: drv.id,
                      label: drv.full_name,
                      sublabel: drv.phone || '',
                      searchText: `${drv.full_name} ${drv.phone || ''} ${drv.driver_code || ''}`,
                    }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Operational Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="available">Available</option>
                    <option value="booked">Assigned / Booked</option>
                    <option value="on_trip">On Trip</option>
                    <option value="maintenance">Maintenance</option>
                    <option value="blocked">Document Verification Pending</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 col-span-2">
                  <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
                  Active in Fleet
                </label>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-700 to-emerald-600 hover:from-blue-800 hover:to-emerald-700 text-white text-sm font-extrabold shadow-md cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Vehicle'}
              </button>
            </div>
            </div>
          </form>
        </div>
      )}

      {docModalVehicle && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleAddDoc} className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h2 className="text-lg font-extrabold text-slate-900">
              Add Document — {docModalVehicle.registration_number || 'Vehicle'}
            </h2>
            {errorMsg && <p className="text-xs font-semibold text-red-600 bg-red-50 p-2 rounded">{errorMsg}</p>}
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Document Type</label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              >
                <option value="INSURANCE">Insurance</option>
                <option value="PERMIT">Permit</option>
                <option value="RC_FRONT">RC (Front)</option>
                <option value="RC_BACK">RC (Back)</option>
                <option value="VEHICLE_PHOTO_FRONT">Vehicle Photo (Front)</option>
                <option value="VEHICLE_PHOTO_BACK">Vehicle Photo (Back)</option>
                <option value="FITNESS">Fitness</option>
                <option value="PUC">PUC</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Document URL / Reference *</label>
              <input
                value={docUrl}
                onChange={(e) => setDocUrl(e.target.value)}
                required
                placeholder="https://... or Policy No"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Expiry Date</label>
              <ModernDatePicker
                value={docExpiry}
                onChange={(val) => setDocExpiry(val)}
                placeholder="Select Document Expiry"
              />
            </div>
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <input type="checkbox" checked={docVerified} onChange={(e) => setDocVerified(e.target.checked)} />
              Verified
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDocModalVehicle(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-bold disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Document'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

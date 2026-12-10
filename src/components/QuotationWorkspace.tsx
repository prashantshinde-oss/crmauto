import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  IndianRupee,
  MessageCircle,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { CompanyTenant, CompanyUser, Lead, Quotation, Vehicle } from '../types';
import {
  calculateMonthlyEmi,
  calculateVehicleOnRoad,
  createId,
  formatCompactPrice,
  formatCurrency,
  formatShortDate,
} from '../utils/formatters';
import {
  buildWhatsAppMessage,
  downloadQuotationPdf,
  shareQuotationToWhatsApp,
} from '../services/pdfQuotation';
import { VehicleImage } from './VehicleImage';

interface QuotationWorkspaceProps {
  company: CompanyTenant;
  currentUser: CompanyUser;
  vehicles: Vehicle[];
  leads: Lead[];
  quotations: Quotation[];
  initialLeadId?: string | null;
  initialVehicleId?: string | null;
  onSaveQuotation: (quotation: Quotation, linkedLeadId?: string) => void;
}

export function QuotationWorkspace({
  company,
  currentUser,
  vehicles,
  leads,
  quotations,
  initialLeadId,
  initialVehicleId,
  onSaveQuotation,
}: QuotationWorkspaceProps) {
  const activeLeads = useMemo(
    () =>
      currentUser.role === 'admin'
        ? leads
        : leads.filter((l) => l.assignedToUserId === currentUser.id),
    [leads, currentUser]
  );

  const [selectedLeadId, setSelectedLeadId] = useState<string>(initialLeadId ?? '');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [budgetMax, setBudgetMax] = useState<number>(1800000);

  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(
    initialVehicleId ?? vehicles[0]?.id ?? ''
  );
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [exShowroom, setExShowroom] = useState<number>(0);
  const [rtoCharges, setRtoCharges] = useState<number>(0);
  const [insurance, setInsurance] = useState<number>(0);
  const [accessoriesPack, setAccessoriesPack] = useState<number>(0);
  const [extendedWarranty, setExtendedWarranty] = useState<number>(0);
  const [discount, setDiscount] = useState<number>(0);
  const [exchangeBonus, setExchangeBonus] = useState<number>(0);

  const [downPayment, setDownPayment] = useState<number>(350000);
  const [interestRate, setInterestRate] = useState<number>(8.75);
  const [tenureMonths, setTenureMonths] = useState<number>(60);
  const [notes, setNotes] = useState<string>(
    'Includes complimentary floor mats, mud flaps, and priority showroom delivery assistance.'
  );

  const [budgetOnlyFilter, setBudgetOnlyFilter] = useState<boolean>(false);
  const [vehicleSearch, setVehicleSearch] = useState('');
  const [statusNotice, setStatusNotice] = useState<{
    message: string;
    waUrl?: string;
  } | null>(null);

  // Sync when lead changes
  useEffect(() => {
    if (initialLeadId) {
      setSelectedLeadId(initialLeadId);
    }
  }, [initialLeadId]);

  useEffect(() => {
    if (initialVehicleId) {
      setSelectedVehicleId(initialVehicleId);
    }
  }, [initialVehicleId]);

  useEffect(() => {
    if (!selectedLeadId) return;
    const lead = leads.find((l) => l.id === selectedLeadId);
    if (!lead) return;
    setCustomerName(lead.customerName);
    setCustomerPhone(lead.phone);
    setBudgetMax(lead.budgetMax || 1800000);
    if (lead.interestedVehicleId && vehicles.some((v) => v.id === lead.interestedVehicleId)) {
      setSelectedVehicleId(lead.interestedVehicleId);
    }
  }, [selectedLeadId, leads, vehicles]);

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) ?? vehicles[0],
    [vehicles, selectedVehicleId]
  );

  // Sync price breakdown whenever selected vehicle changes
  useEffect(() => {
    if (!selectedVehicle) return;
    setSelectedColor(selectedVehicle.colors[0] ?? 'Standard Finish');
    setExShowroom(selectedVehicle.exShowroom);
    setRtoCharges(selectedVehicle.rtoCharges);
    setInsurance(selectedVehicle.insurance);
    setAccessoriesPack(selectedVehicle.accessoriesPack);
    setExtendedWarranty(selectedVehicle.extendedWarranty);
    setDiscount(0);
    setExchangeBonus(0);
    const baseOnRoad = calculateVehicleOnRoad(selectedVehicle);
    setDownPayment(Math.round(baseOnRoad * 0.2));
  }, [selectedVehicle?.id]);

  const filteredVehicles = useMemo(() => {
    return vehicles.filter((v) => {
      const onRoad = calculateVehicleOnRoad(v);
      const matchesBudget = !budgetOnlyFilter || budgetMax <= 0 || onRoad <= budgetMax * 1.05;
      const q = vehicleSearch.trim().toLowerCase();
      const matchesQuery =
        !q ||
        v.model.toLowerCase().includes(q) ||
        v.variant.toLowerCase().includes(q) ||
        v.fuelType.toLowerCase().includes(q);
      return matchesBudget && matchesQuery;
    });
  }, [vehicles, budgetOnlyFilter, budgetMax, vehicleSearch]);

  const onRoadPrice = Math.max(
    0,
    exShowroom + rtoCharges + insurance + accessoriesPack + extendedWarranty - discount - exchangeBonus
  );
  const loanAmount = Math.max(0, onRoadPrice - downPayment);
  const monthlyEmi = calculateMonthlyEmi(loanAmount, interestRate, tenureMonths);

  const budgetDelta = budgetMax > 0 ? onRoadPrice - budgetMax : 0;
  const isWithinBudget = budgetMax <= 0 || onRoadPrice <= budgetMax;

  const buildQuotationRecord = (sharedViaWhatsApp: boolean): Quotation => {
    const numSuffix = Math.floor(1000 + Math.random() * 9000);
    const prefix = company.dealerCode.split('-')[1] || 'AUTO';
    const validUntilDate = new Date(Date.now() + 7 * 86400 * 1000).toISOString();

    return {
      id: createId('qt'),
      quotationNumber: `QT-${prefix}-${new Date().getFullYear()}-${numSuffix}`,
      companyId: company.id,
      leadId: selectedLeadId || 'walkin',
      customerName: customerName.trim() || 'Showroom Guest',
      customerPhone: customerPhone.trim() || '+91 90000 00000',
      customerBudgetMax: budgetMax,
      salespersonId: currentUser.id,
      salespersonName: currentUser.name,
      salespersonPhone: currentUser.phone,
      vehicleId: selectedVehicle?.id ?? '',
      vehicleName: selectedVehicle ? `${selectedVehicle.brand} ${selectedVehicle.model}` : 'Vehicle',
      variant: selectedVehicle?.variant ?? 'Standard',
      selectedColor: selectedColor || 'Standard',
      fuelType: selectedVehicle?.fuelType ?? 'Petrol',
      transmission: selectedVehicle?.transmission ?? 'Automatic',
      exShowroom,
      rtoCharges,
      insurance,
      accessoriesPack,
      extendedWarranty,
      discount,
      exchangeBonus,
      onRoadPrice,
      downPayment,
      loanAmount,
      interestRate,
      tenureMonths,
      monthlyEmi,
      validUntil: validUntilDate,
      notes,
      sharedViaWhatsApp,
      createdAt: new Date().toISOString(),
    };
  };

  const handleDownloadPdf = () => {
    if (!selectedVehicle) return;
    if (!customerName.trim() || !customerPhone.trim()) {
      setStatusNotice({
        message: 'Please enter customer name and WhatsApp phone number before generating PDF.',
      });
      return;
    }
    const qt = buildQuotationRecord(false);
    const filename = downloadQuotationPdf(qt, company);
    onSaveQuotation(qt, selectedLeadId || undefined);
    setStatusNotice({
      message: `Saved ${qt.quotationNumber} and downloaded ${filename}.`,
    });
  };

  const handleWhatsAppShare = async () => {
    if (!selectedVehicle) return;
    if (!customerName.trim() || !customerPhone.trim()) {
      setStatusNotice({
        message: 'Please enter customer name and WhatsApp phone number before sharing.',
      });
      return;
    }
    const qt = buildQuotationRecord(true);
    onSaveQuotation(qt, selectedLeadId || undefined);
    const result = await shareQuotationToWhatsApp(qt, company);
    setStatusNotice({
      message:
        result.mode === 'native-share'
          ? `Quotation ${qt.quotationNumber} PDF shared via device share sheet.`
          : `Downloaded ${result.filename} and opened WhatsApp chat with ${qt.customerName}. Attach the downloaded PDF in WhatsApp if not attached automatically.`,
      waUrl: result.waUrl,
    });
  };

  const previewDraft: Quotation = useMemo(
    () => ({
      id: 'preview',
      quotationNumber: `QT-${company.dealerCode.split('-')[1] || 'AUTO'}-DRAFT`,
      companyId: company.id,
      leadId: selectedLeadId || 'walkin',
      customerName: customerName.trim() || 'Customer Name',
      customerPhone: customerPhone.trim() || '+91 98XXX XXXXX',
      customerBudgetMax: budgetMax,
      salespersonId: currentUser.id,
      salespersonName: currentUser.name,
      salespersonPhone: currentUser.phone,
      vehicleId: selectedVehicle?.id ?? '',
      vehicleName: selectedVehicle ? `${selectedVehicle.brand} ${selectedVehicle.model}` : 'Select Vehicle',
      variant: selectedVehicle?.variant ?? 'Variant',
      selectedColor: selectedColor || 'Standard',
      fuelType: selectedVehicle?.fuelType ?? 'Petrol',
      transmission: selectedVehicle?.transmission ?? 'Automatic',
      exShowroom,
      rtoCharges,
      insurance,
      accessoriesPack,
      extendedWarranty,
      discount,
      exchangeBonus,
      onRoadPrice,
      downPayment,
      loanAmount,
      interestRate,
      tenureMonths,
      monthlyEmi,
      validUntil: new Date(Date.now() + 7 * 86400 * 1000).toISOString(),
      notes,
      sharedViaWhatsApp: false,
      createdAt: new Date().toISOString(),
    }),
    [
      company,
      selectedLeadId,
      customerName,
      customerPhone,
      budgetMax,
      currentUser,
      selectedVehicle,
      selectedColor,
      exShowroom,
      rtoCharges,
      insurance,
      accessoriesPack,
      extendedWarranty,
      discount,
      exchangeBonus,
      onRoadPrice,
      downPayment,
      loanAmount,
      interestRate,
      tenureMonths,
      monthlyEmi,
      notes,
    ]
  );

  if (vehicles.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
        <FileText className="h-10 w-10 text-slate-400 mx-auto" />
        <h3 className="mt-3 text-lg font-semibold text-slate-900">No Vehicles in Showroom Catalog</h3>
        <p className="mt-1 text-sm text-slate-600">
          Ask your dealership admin to add vehicles to {company.name} before generating quotations.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {statusNotice && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-sm text-emerald-900">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
            <span>{statusNotice.message}</span>
          </div>
          {statusNotice.waUrl && (
            <a
              href={statusNotice.waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800 whitespace-nowrap shrink-0 min-h-[40px]"
            >
              Open WhatsApp Chat
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Configuration Column */}
        <div className="lg:col-span-7 space-y-5">
          {/* Customer & Budget Section */}
          <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                1. Customer & Target Budget
              </h2>
              {activeLeads.length > 0 && (
                <select
                  aria-label="Load from enquiry"
                  value={selectedLeadId}
                  onChange={(e) => setSelectedLeadId(e.target.value)}
                  className="text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700 min-h-[40px] max-w-full"
                >
                  <option value="">Walk-in / Manual Customer</option>
                  {activeLeads.map((lead) => (
                    <option key={lead.id} value={lead.id}>
                      {lead.customerName} ({formatCompactPrice(lead.budgetMax, company.currency)})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Customer Name
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Siddharth Malhotra"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 min-h-[44px]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  WhatsApp Number
                </label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+91 98220 31450"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900 min-h-[44px]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Max Budget ({company.currency})
                </label>
                <input
                  type="number"
                  value={budgetMax}
                  onChange={(e) => setBudgetMax(Math.max(0, Number(e.target.value)))}
                  step={50000}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 min-h-[44px]"
                />
              </div>
            </div>
          </section>

          {/* Budget-Matched Vehicle Picker */}
          <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  2. Budget-Matched Showroom Vehicles
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Showing models from {company.name} inventory
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBudgetOnlyFilter((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors min-h-[40px] whitespace-nowrap shrink-0 ${
                    budgetOnlyFilter
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  {budgetOnlyFilter ? 'Within Budget Only' : 'All Inventory'}
                </button>
              </div>
            </div>

            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={vehicleSearch}
                onChange={(e) => setVehicleSearch(e.target.value)}
                placeholder="Filter vehicle by model, variant, or fuel..."
                className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 min-h-[44px]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredVehicles.map((vehicle) => {
                const vehicleOnRoad = calculateVehicleOnRoad(vehicle);
                const fits = budgetMax <= 0 || vehicleOnRoad <= budgetMax;
                const isSelected = selectedVehicle?.id === vehicle.id;

                return (
                  <button
                    key={vehicle.id}
                    type="button"
                    onClick={() => setSelectedVehicleId(vehicle.id)}
                    className={`text-left rounded-xl border p-3 transition-colors flex gap-3 items-center min-h-[76px] ${
                      isSelected
                        ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <VehicleImage
                      src={vehicle.imageUrl}
                      alt={`${vehicle.brand} ${vehicle.model}`}
                      modelName={vehicle.model}
                      className="w-20 h-14 rounded-lg shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {vehicle.brand} {vehicle.model}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {vehicle.variant} · {vehicle.fuelType}
                      </p>
                      <div className="mt-1 flex items-center gap-2 text-xs tabular-nums">
                        <span className="font-semibold text-slate-900">
                          {formatCompactPrice(vehicleOnRoad, company.currency)}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className={fits ? 'text-emerald-700 font-medium' : 'text-amber-700'}>
                          {fits ? 'Fits budget' : 'Above budget'}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
              {filteredVehicles.length === 0 && (
                <div className="col-span-full py-6 text-center text-sm text-slate-500">
                  No models match the current budget filter. Toggle "All Inventory" to see all models.
                </div>
              )}
            </div>

            {selectedVehicle && (
              <div className="pt-2 border-t border-slate-100">
                <label className="block text-xs font-medium text-slate-600 mb-2">
                  Exterior Color Finish
                </label>
                <div className="flex flex-wrap gap-2">
                  {selectedVehicle.colors.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setSelectedColor(color)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors min-h-[36px] ${
                        selectedColor === color
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {color}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Price Customization & Finance */}
          <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              3. Pricing, Discounts & EMI Calculator
            </h2>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[
                { label: 'Ex-Showroom', value: exShowroom, setter: setExShowroom },
                { label: 'RTO & Reg.', value: rtoCharges, setter: setRtoCharges },
                { label: 'Insurance', value: insurance, setter: setInsurance },
                { label: 'Accessories', value: accessoriesPack, setter: setAccessoriesPack },
                { label: 'Ext. Warranty', value: extendedWarranty, setter: setExtendedWarranty },
                { label: 'Dealer Discount', value: discount, setter: setDiscount },
                { label: 'Exchange Bonus', value: exchangeBonus, setter: setExchangeBonus },
              ].map((field) => (
                <div key={field.label}>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {field.label}
                  </label>
                  <input
                    type="number"
                    value={field.value}
                    onChange={(e) => field.setter(Math.max(0, Number(e.target.value)))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 min-h-[42px]"
                  />
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Down Payment
                </label>
                <input
                  type="number"
                  value={downPayment}
                  onChange={(e) => setDownPayment(Math.max(0, Number(e.target.value)))}
                  step={25000}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Interest Rate (% p.a.)
                </label>
                <input
                  type="number"
                  value={interestRate}
                  onChange={(e) => setInterestRate(Math.max(0, Number(e.target.value)))}
                  step={0.25}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Loan Tenure
                </label>
                <select
                  value={tenureMonths}
                  onChange={(e) => setTenureMonths(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 bg-white min-h-[42px]"
                >
                  <option value={36}>36 Months (3 Yrs)</option>
                  <option value={48}>48 Months (4 Yrs)</option>
                  <option value={60}>60 Months (5 Yrs)</option>
                  <option value={72}>72 Months (6 Yrs)</option>
                  <option value={84}>84 Months (7 Yrs)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Quotation Remarks & Delivery Notes
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
          </section>
        </div>

        {/* Right Live Proforma PDF Preview & WhatsApp Share */}
        <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-20">
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div
              className="h-2 w-full"
              style={{ backgroundColor: company.accentColor }}
            />
            <div className="p-5 sm:p-6 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Proforma Quotation Preview
                  </p>
                  <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                    {company.name}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {company.city} · Dealer {company.dealerCode}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs font-mono text-slate-600 block">
                    {formatShortDate(previewDraft.createdAt)}
                  </span>
                  <span
                    className={`text-xs font-medium block mt-1 ${
                      isWithinBudget ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {isWithinBudget
                      ? 'Within Customer Budget'
                      : `${formatCompactPrice(budgetDelta, company.currency)} above budget`}
                  </span>
                </div>
              </div>

              <div className="border-t border-b border-slate-100 py-3 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">Customer</span>
                  <span className="font-semibold text-slate-900 block mt-0.5 truncate">
                    {previewDraft.customerName}
                  </span>
                  <span className="text-slate-600 font-mono tabular-nums">
                    {previewDraft.customerPhone}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Vehicle Spec</span>
                  <span className="font-semibold text-slate-900 block mt-0.5 truncate">
                    {previewDraft.vehicleName}
                  </span>
                  <span className="text-slate-600 truncate block">
                    {previewDraft.variant} · {previewDraft.selectedColor}
                  </span>
                </div>
              </div>

              {/* Breakdown table */}
              <div className="space-y-2 text-sm tabular-nums">
                <div className="flex justify-between text-slate-600">
                  <span>Ex-Showroom Price</span>
                  <span className="font-mono text-slate-900">
                    {formatCurrency(exShowroom, company.currency)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>RTO & Registration</span>
                  <span className="font-mono text-slate-900">
                    {formatCurrency(rtoCharges, company.currency)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Comprehensive Insurance</span>
                  <span className="font-mono text-slate-900">
                    {formatCurrency(insurance, company.currency)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Accessories & Ext. Warranty</span>
                  <span className="font-mono text-slate-900">
                    {formatCurrency(accessoriesPack + extendedWarranty, company.currency)}
                  </span>
                </div>
                {discount + exchangeBonus > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Total Discount & Exchange Bonus</span>
                    <span className="font-mono">
                      -{formatCurrency(discount + exchangeBonus, company.currency)}
                    </span>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-200 flex items-baseline justify-between">
                  <span className="font-semibold text-slate-900">Net On-Road Price</span>
                  <span className="text-xl font-bold font-mono text-slate-900">
                    {formatCurrency(onRoadPrice, company.currency)}
                  </span>
                </div>
              </div>

              {/* EMI Highlight Box */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex items-center justify-between gap-3">
                <div>
                  <span className="text-xs text-slate-500 block">
                    Est. Monthly EMI ({tenureMonths} mo @ {interestRate}%)
                  </span>
                  <span className="text-base font-bold font-mono tabular-nums text-slate-900">
                    {formatCurrency(monthlyEmi, company.currency)} / mo
                  </span>
                </div>
                <div className="text-right text-xs text-slate-600 tabular-nums">
                  <span className="block">Down: {formatCompactPrice(downPayment, company.currency)}</span>
                  <span className="block">Loan: {formatCompactPrice(loanAmount, company.currency)}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-semibold hover:bg-slate-50 transition-colors min-h-[48px] whitespace-nowrap"
                >
                  <Download className="h-4 w-4" />
                  Download PDF
                </button>
                <button
                  type="button"
                  onClick={handleWhatsAppShare}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors min-h-[48px] whitespace-nowrap"
                >
                  <MessageCircle className="h-4 w-4" />
                  Share PDF on WhatsApp
                </button>
              </div>
            </div>
          </div>

          {/* WhatsApp Message Preview */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-medium text-slate-700">WhatsApp Message Text Preview</span>
              <span>Auto-attached with PDF</span>
            </div>
            <pre className="text-xs text-slate-600 whitespace-pre-wrap font-sans bg-slate-50 rounded-xl p-3 max-h-40 overflow-y-auto border border-slate-100">
              {buildWhatsAppMessage(previewDraft, company)}
            </pre>
          </div>
        </div>
      </div>

      {/* Saved Quotations History for this company */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Recent Quotations Issued ({quotations.length})
            </h3>
            <p className="text-xs text-slate-500">
              Stored privately inside {company.name} partition
            </p>
          </div>
        </div>

        {quotations.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-500">
            No quotations issued yet. Build your first budget-matched quote above.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {quotations.slice(0, 10).map((qt) => (
              <div
                key={qt.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <span className="truncate">{qt.customerName}</span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="font-mono text-xs text-slate-500">{qt.quotationNumber}</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    {qt.vehicleName} ({qt.variant}) · Advisor: {qt.salespersonName} ·{' '}
                    {formatShortDate(qt.createdAt)}
                  </p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  <div className="text-left sm:text-right tabular-nums">
                    <span className="text-sm font-bold font-mono text-slate-900 block">
                      {formatCurrency(qt.onRoadPrice, company.currency)}
                    </span>
                    <span className="text-xs text-slate-500 block">
                      {qt.sharedViaWhatsApp ? 'Shared on WhatsApp' : 'PDF Downloaded'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => downloadQuotationPdf(qt, company)}
                      title="Download PDF"
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => shareQuotationToWhatsApp(qt, company)}
                      title="Share on WhatsApp"
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                      <MessageCircle className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

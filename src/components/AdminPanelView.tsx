import React, { useMemo, useState } from 'react';
import {
  Building2,
  Download,
  Plus,
  RotateCcw,
} from 'lucide-react';
import {
  BodyType,
  CompanyDatabasePartition,
  CompanyPartitionSummary,
  CompanyTenant,
  CompanyUser,
  CurrencyCode,
  FuelType,
  LeadStage,
  UserRole,
  Vehicle,
} from '../types';
import {
  calculateVehicleOnRoad,
  createId,
  formatCompactPrice,
  formatCurrency,
  formatDateTime,
  formatShortDate,
} from '../utils/formatters';
import { IMG_COMPACT_SUV, IMG_ELECTRIC_SEDAN } from '../constants/images';
import { fetchCompanyPartition } from '../services/apiClient';
import { VehicleImage } from './VehicleImage';

export type AdminSection = 'overview' | 'leads' | 'vehicles' | 'team' | 'tenants';

interface AdminPanelViewProps {
  section: AdminSection;
  onSectionChange: (section: AdminSection) => void;
  company: CompanyTenant;
  allCompanies: CompanyTenant[];
  summaries: Record<string, CompanyPartitionSummary>;
  partition: CompanyDatabasePartition;
  onSwitchCompany: (companyId: string) => void;
  onReassignLead: (leadId: string, newUserId: string) => void;
  onUpdateLeadStage: (leadId: string, stage: LeadStage) => void;
  onAddVehicle: (vehicle: Vehicle) => void;
  onUpdateVehicleStock: (vehicleId: string, stock: number) => void;
  onAddUser: (user: CompanyUser) => void;
  onToggleUserActive: (userId: string) => void;
  onProvisionCompany: (
    newCompany: CompanyTenant,
    adminUser: CompanyUser,
    salesUser: CompanyUser,
    starterVehicles: Vehicle[]
  ) => void;
  onResetCompanyData: (companyId: string) => void;
}

const STAGES: LeadStage[] = [
  'New Enquiry',
  'Test Drive',
  'Quote Sent',
  'Negotiation',
  'Booked',
  'Lost',
];

export function AdminPanelView({
  section,
  onSectionChange,
  company,
  allCompanies,
  summaries,
  partition,
  onSwitchCompany,
  onReassignLead,
  onUpdateLeadStage,
  onAddVehicle,
  onUpdateVehicleStock,
  onAddUser,
  onToggleUserActive,
  onProvisionCompany,
  onResetCompanyData,
}: AdminPanelViewProps) {
  const [leadStageFilter, setLeadStageFilter] = useState<'All' | LeadStage>('All');
  const [leadAdvisorFilter, setLeadAdvisorFilter] = useState<string>('All');

  // Add Vehicle State
  const [showAddVehicle, setShowAddVehicle] = useState(false);
  const [vBrand, setVBrand] = useState(company.brand.split(' ')[0] || 'Apex');
  const [vModel, setVModel] = useState('');
  const [vVariant, setVVariant] = useState('');
  const [vBodyType, setVBodyType] = useState<BodyType>('SUV');
  const [vFuel, setVFuel] = useState<FuelType>('Petrol');
  const [vTransmission, setVTransmission] = useState('Automatic');
  const [vExShowroom, setVExShowroom] = useState(1450000);
  const [vRto, setVRto] = useState(145000);
  const [vInsurance, setVInsurance] = useState(52000);
  const [vStock, setVStock] = useState(3);

  // Add Team User State
  const [showAddUser, setShowAddUser] = useState(false);
  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uPhone, setUPhone] = useState('');
  const [uRole, setURole] = useState<UserRole>('salesperson');
  const [uDesignation, setUDesignation] = useState('Sales Executive');
  const [uTarget, setUTarget] = useState(12);

  // Provision New Company Tenant State
  const [showNewCompany, setShowNewCompany] = useState(false);
  const [cName, setCName] = useState('');
  const [cBrand, setCBrand] = useState('');
  const [cCity, setCCity] = useState('');
  const [cAddress, setCAddress] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cGstin, setCGstin] = useState('');
  const [cCurrency, setCCurrency] = useState<CurrencyCode>('INR');
  const [cAccent, setCAccent] = useState('#1D4ED8');
  const [cAdminName, setCAdminName] = useState('');
  const [cSalesName, setCSalesName] = useState('');

  const { users, vehicles, leads, followUps, quotations } = partition;

  const bookedLeads = useMemo(() => leads.filter((l) => l.stage === 'Booked'), [leads]);
  const activeLeads = useMemo(
    () => leads.filter((l) => l.stage !== 'Booked' && l.stage !== 'Lost'),
    [leads]
  );
  const totalQuotedValue = useMemo(
    () => quotations.reduce((sum, q) => sum + q.onRoadPrice, 0),
    [quotations]
  );
  const whatsappSharedCount = useMemo(
    () => quotations.filter((q) => q.sharedViaWhatsApp).length,
    [quotations]
  );

  const stageCounts = useMemo(() => {
    return STAGES.map((stage) => ({
      stage,
      count: leads.filter((l) => l.stage === stage).length,
    }));
  }, [leads]);

  const salespersonPerformance = useMemo(() => {
    return users
      .filter((u) => u.role === 'salesperson')
      .map((u) => {
        const assigned = leads.filter((l) => l.assignedToUserId === u.id);
        const booked = assigned.filter((l) => l.stage === 'Booked').length;
        const quotes = quotations.filter((q) => q.salespersonId === u.id).length;
        const pendingFu = followUps.filter(
          (f) => f.userId === u.id && f.status === 'pending'
        ).length;
        const convRate =
          assigned.length > 0 ? Math.round((booked / assigned.length) * 100) : 0;
        return {
          user: u,
          assignedCount: assigned.length,
          bookedCount: booked,
          quotesCount: quotes,
          pendingFollowUps: pendingFu,
          convRate,
        };
      });
  }, [users, leads, quotations, followUps]);

  const filteredLeads = useMemo(() => {
    return leads.filter((l) => {
      const mStage = leadStageFilter === 'All' || l.stage === leadStageFilter;
      const mUser = leadAdvisorFilter === 'All' || l.assignedToUserId === leadAdvisorFilter;
      return mStage && mUser;
    });
  }, [leads, leadStageFilter, leadAdvisorFilter]);

  const handleCreateVehicle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vModel.trim() || !vVariant.trim()) return;
    const newV: Vehicle = {
      id: createId('veh'),
      companyId: company.id,
      brand: vBrand.trim() || company.brand,
      model: vModel.trim(),
      variant: vVariant.trim(),
      bodyType: vBodyType,
      fuelType: vFuel,
      transmission: vTransmission,
      exShowroom: vExShowroom,
      rtoCharges: vRto,
      insurance: vInsurance,
      accessoriesPack: 15000,
      extendedWarranty: 15000,
      colors: ['Pearl White', 'Metallic Silver', 'Graphite Grey'],
      inStockCount: vStock,
      imageUrl: vFuel === 'Electric' ? IMG_ELECTRIC_SEDAN : IMG_COMPACT_SUV,
      highlights: [`${vFuel} Powertrain`, `${vTransmission}`, 'Factory Warranty'],
    };
    onAddVehicle(newV);
    setVModel('');
    setVVariant('');
    setShowAddVehicle(false);
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uName.trim() || !uPhone.trim()) return;
    const newU: CompanyUser = {
      id: createId('usr'),
      companyId: company.id,
      name: uName.trim(),
      email: uEmail.trim() || `${uName.toLowerCase().replace(/\s+/g, '.')}@dealership.in`,
      phone: uPhone.trim(),
      role: uRole,
      designation: uDesignation.trim() || (uRole === 'admin' ? 'Showroom Manager' : 'Sales Advisor'),
      monthlyTarget: uTarget,
      active: true,
      pin: '1234',
    };
    onAddUser(newU);
    setUName('');
    setUEmail('');
    setUPhone('');
    setShowAddUser(false);
  };

  const handleCreateCompany = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim() || !cCity.trim()) return;
    const slug = cName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 24);
    const companyId = `${slug || 'auto'}-${Date.now().toString(36).slice(-4)}`;
    const dealerCode = `DLR-${cCity.slice(0, 3).toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`;

    const newCompany: CompanyTenant = {
      id: companyId,
      name: cName.trim(),
      brand: cBrand.trim() || cName.trim(),
      city: cCity.trim(),
      address: cAddress.trim() || `${cCity.trim()} Main Showroom`,
      phone: cPhone.trim() || '+91 98000 00000',
      email: cEmail.trim() || `sales@${slug}.in`,
      gstin: cGstin.trim() || '27AABCN0001A1Z5',
      dealerCode,
      accentColor: cAccent,
      currency: cCurrency,
      plan: 'Enterprise',
      createdAt: new Date().toISOString(),
    };

    const adminUser: CompanyUser = {
      id: createId('usr'),
      companyId,
      name: cAdminName.trim() || 'Showroom Admin',
      email: newCompany.email,
      phone: newCompany.phone,
      role: 'admin',
      designation: 'Dealership Head',
      monthlyTarget: 30,
      active: true,
      pin: '1000',
    };

    const salesUser: CompanyUser = {
      id: createId('usr'),
      companyId,
      name: cSalesName.trim() || 'Lead Sales Advisor',
      email: `advisor@${slug}.in`,
      phone: newCompany.phone,
      role: 'salesperson',
      designation: 'Sales Executive',
      monthlyTarget: 12,
      active: true,
      pin: '1001',
    };

    const starterVehicle: Vehicle = {
      id: createId('veh'),
      companyId,
      brand: newCompany.brand.split(' ')[0] || 'Flagship',
      model: 'Showroom Edition',
      variant: 'ZX Automatic',
      bodyType: 'SUV',
      fuelType: 'Petrol',
      transmission: 'Automatic',
      exShowroom: cCurrency === 'USD' ? 32000 : 1490000,
      rtoCharges: cCurrency === 'USD' ? 2400 : 145000,
      insurance: cCurrency === 'USD' ? 1200 : 54000,
      accessoriesPack: cCurrency === 'USD' ? 500 : 18000,
      extendedWarranty: cCurrency === 'USD' ? 800 : 19000,
      colors: ['Slate Blue', 'Pearl White'],
      inStockCount: 4,
      imageUrl: IMG_COMPACT_SUV,
      highlights: ['Showroom Ready', '5-Year Warranty'],
    };

    onProvisionCompany(newCompany, adminUser, salesUser, [starterVehicle]);
    setCName('');
    setCBrand('');
    setCCity('');
    setCAddress('');
    setCPhone('');
    setCEmail('');
    setCGstin('');
    setCAdminName('');
    setCSalesName('');
    setShowNewCompany(false);
  };

  const handleExportCompanyPartition = async (targetCompany: CompanyTenant) => {
    const data = await fetchCompanyPartition(targetCompany.id);
    const payload = {
      exportedAt: new Date().toISOString(),
      tenant: targetCompany,
      storagePath: summaries[targetCompany.id]?.storagePath ?? `database/companies/${targetCompany.id}/`,
      partition: data.partition,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${targetCompany.id}_node_database_backup.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 pb-16 lg:pb-10">
      {/* Compact Tablet/Mobile Admin Section Strip (visible when desktop sidebar is hidden) */}
      <div className="flex lg:hidden items-center gap-1.5 overflow-x-auto bg-white border border-slate-200 rounded-xl p-1.5">
        {[
          { id: 'overview' as AdminSection, label: 'Overview' },
          { id: 'leads' as AdminSection, label: 'All Enquiries' },
          { id: 'vehicles' as AdminSection, label: 'Vehicles' },
          { id: 'team' as AdminSection, label: 'Sales Team' },
          { id: 'tenants' as AdminSection, label: 'Companies & DB' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSectionChange(item.id)}
            className={`px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 min-h-[38px] ${
              section === item.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* OVERVIEW SECTION */}
      {section === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-xs font-medium text-slate-500">Total Enquiries</span>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {leads.length}
              </p>
              <span className="text-xs text-slate-500 mt-1 block">
                {activeLeads.length} active pipeline
              </span>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-xs font-medium text-slate-500">Quotations Issued</span>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {quotations.length}
              </p>
              <span className="text-xs text-emerald-700 font-medium mt-1 block">
                {whatsappSharedCount} sent via WhatsApp
              </span>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-xs font-medium text-slate-500">Quoted Value</span>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {formatCompactPrice(totalQuotedValue, company.currency)}
              </p>
              <span className="text-xs text-slate-500 mt-1 block">
                On-road value quoted
              </span>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-xs font-medium text-slate-500">Showroom Bookings</span>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {bookedLeads.length}
              </p>
              <span className="text-xs text-slate-500 mt-1 block">
                {vehicles.reduce((sum, v) => sum + v.inStockCount, 0)} units in stock
              </span>
            </div>
          </div>

          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Showroom Pipeline Funnel
              </h2>
              <p className="text-xs text-slate-500">
                Stage breakdown strictly for {company.name}
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {stageCounts.map((s) => {
                const pct = leads.length > 0 ? Math.round((s.count / leads.length) * 100) : 0;
                return (
                  <div
                    key={s.stage}
                    className="border border-slate-200 rounded-xl p-3 bg-slate-50/70"
                  >
                    <span className="text-xs text-slate-500 block truncate">{s.stage}</span>
                    <span className="text-xl font-bold font-mono tabular-nums text-slate-900 block mt-1">
                      {s.count}
                    </span>
                    <span className="text-xs text-slate-500 font-mono tabular-nums">{pct}%</span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <h2 className="text-base font-semibold text-slate-900">
                Sales Executive Performance
              </h2>
              <p className="text-xs text-slate-500">
                User-based enquiry tracking, quotations sent, and target attainment
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4 font-medium">Executive</th>
                    <th className="py-3 px-4 font-medium text-right">Assigned</th>
                    <th className="py-3 px-4 font-medium text-right">Quotes</th>
                    <th className="py-3 px-4 font-medium text-right">Booked</th>
                    <th className="py-3 px-4 font-medium text-right">Target</th>
                    <th className="py-3 px-4 font-medium text-right">Conv. Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {salespersonPerformance.map((row) => (
                    <tr key={row.user.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-900 block">
                          {row.user.name}
                        </span>
                        <span className="text-xs text-slate-500">{row.user.designation}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono">{row.assignedCount}</td>
                      <td className="py-3 px-4 text-right font-mono">{row.quotesCount}</td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-700">
                        {row.bookedCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-600">
                        {row.user.monthlyTarget}
                      </td>
                      <td className="py-3 px-4 text-right font-mono">{row.convRate}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ALL ENQUIRIES SECTION */}
      {section === 'leads' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Company Enquiries ({filteredLeads.length})
              </h2>
              <p className="text-xs text-slate-500">
                Reassign enquiries across sales executives or update pipeline status
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Filter by stage"
                value={leadStageFilter}
                onChange={(e) => setLeadStageFilter(e.target.value as 'All' | LeadStage)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white min-h-[38px]"
              >
                <option value="All">All Stages</option>
                {STAGES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by executive"
                value={leadAdvisorFilter}
                onChange={(e) => setLeadAdvisorFilter(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white min-h-[38px]"
              >
                <option value="All">All Salespeople</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-medium">Customer</th>
                  <th className="py-3 px-4 font-medium">Budget</th>
                  <th className="py-3 px-4 font-medium">Stage</th>
                  <th className="py-3 px-4 font-medium">Assigned To</th>
                  <th className="py-3 px-4 font-medium text-right">Next Follow-up</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLeads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <span className="font-semibold text-slate-900 block">
                        {lead.customerName}
                      </span>
                      <span className="text-xs text-slate-500 font-mono tabular-nums">
                        {lead.phone} · {lead.source}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                      {formatCompactPrice(lead.budgetMin, company.currency)}–
                      {formatCompactPrice(lead.budgetMax, company.currency)}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        aria-label={`Stage for ${lead.customerName}`}
                        value={lead.stage}
                        onChange={(e) =>
                          onUpdateLeadStage(lead.id, e.target.value as LeadStage)
                        }
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white min-h-[36px]"
                      >
                        {STAGES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        aria-label={`Assignee for ${lead.customerName}`}
                        value={lead.assignedToUserId}
                        onChange={(e) => onReassignLead(lead.id, e.target.value)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white min-h-[36px]"
                      >
                        {users
                          .filter((u) => u.active)
                          .map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name}
                            </option>
                          ))}
                      </select>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                      {formatDateTime(lead.nextFollowUpAt)}
                    </td>
                  </tr>
                ))}
                {filteredLeads.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-sm text-slate-500">
                      No enquiries match the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* VEHICLE MASTER SECTION */}
      {section === 'vehicles' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Vehicle Inventory & Pricing Master
              </h2>
              <p className="text-xs text-slate-500">
                Models stored inside database/companies/{company.id}/vehicles.json
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddVehicle((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 min-h-[40px] whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Add Vehicle Model
            </button>
          </div>

          {showAddVehicle && (
            <form
              onSubmit={handleCreateVehicle}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
            >
              <h3 className="text-sm font-semibold text-slate-900">
                Add Vehicle to {company.name}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={vBrand}
                  onChange={(e) => setVBrand(e.target.value)}
                  placeholder="Brand (e.g. Crest)"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-[40px]"
                />
                <input
                  type="text"
                  required
                  value={vModel}
                  onChange={(e) => setVModel(e.target.value)}
                  placeholder="Model (e.g. Horizon SUV)"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-[40px]"
                />
                <input
                  type="text"
                  required
                  value={vVariant}
                  onChange={(e) => setVVariant(e.target.value)}
                  placeholder="Variant (e.g. SX Automatic)"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-[40px]"
                />
                <select
                  value={vBodyType}
                  onChange={(e) => setVBodyType(e.target.value as BodyType)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white min-h-[40px]"
                >
                  <option value="SUV">SUV</option>
                  <option value="Sedan">Sedan</option>
                  <option value="Hatchback">Hatchback</option>
                  <option value="MPV">MPV</option>
                  <option value="EV">EV</option>
                </select>
                <select
                  value={vFuel}
                  onChange={(e) => setVFuel(e.target.value as FuelType)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white min-h-[40px]"
                >
                  <option value="Petrol">Petrol</option>
                  <option value="Diesel">Diesel</option>
                  <option value="Electric">Electric</option>
                  <option value="Hybrid">Hybrid</option>
                  <option value="CNG">CNG</option>
                </select>
                <input
                  type="text"
                  value={vTransmission}
                  onChange={(e) => setVTransmission(e.target.value)}
                  placeholder="Transmission"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-[40px]"
                />
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Ex-Showroom</label>
                  <input
                    type="number"
                    value={vExShowroom}
                    onChange={(e) => setVExShowroom(Math.max(0, Number(e.target.value)))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono min-h-[40px]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">RTO Charges</label>
                  <input
                    type="number"
                    value={vRto}
                    onChange={(e) => setVRto(Math.max(0, Number(e.target.value)))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono min-h-[40px]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Insurance & Stock</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      value={vInsurance}
                      onChange={(e) => setVInsurance(Math.max(0, Number(e.target.value)))}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono min-h-[40px]"
                    />
                    <input
                      type="number"
                      value={vStock}
                      onChange={(e) => setVStock(Math.max(0, Number(e.target.value)))}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono min-h-[40px]"
                    />
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddVehicle(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium min-h-[38px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold min-h-[38px]"
                >
                  Save Vehicle
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {vehicles.map((v) => (
              <div
                key={v.id}
                className="bg-white border border-slate-200 rounded-xl p-4 flex gap-4 items-center"
              >
                <VehicleImage
                  src={v.imageUrl}
                  alt={`${v.brand} ${v.model}`}
                  modelName={v.model}
                  className="w-24 h-20 rounded-lg shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="text-sm font-bold text-slate-900 truncate">
                    {v.brand} {v.model}
                  </h3>
                  <p className="text-xs text-slate-500 truncate">
                    {v.variant} · {v.fuelType} · {v.transmission}
                  </p>
                  <p className="text-xs font-mono tabular-nums text-slate-900 font-semibold">
                    On-Road: {formatCurrency(calculateVehicleOnRoad(v), company.currency)}
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <span className="text-xs text-slate-500">Showroom Stock:</span>
                    <button
                      type="button"
                      onClick={() => onUpdateVehicleStock(v.id, Math.max(0, v.inStockCount - 1))}
                      className="w-7 h-7 rounded-md border border-slate-200 text-xs font-bold hover:bg-slate-50"
                    >
                      -
                    </button>
                    <span className="text-xs font-mono font-semibold w-5 text-center tabular-nums">
                      {v.inStockCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateVehicleStock(v.id, v.inStockCount + 1)}
                      className="w-7 h-7 rounded-md border border-slate-200 text-xs font-bold hover:bg-slate-50"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SALES TEAM SECTION */}
      {section === 'team' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Showroom Team & User Access ({users.length})
              </h2>
              <p className="text-xs text-slate-500">
                Manage sales executives and admins for {company.name}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddUser((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 min-h-[40px]"
            >
              <Plus className="h-4 w-4" />
              Add Team User
            </button>
          </div>

          {showAddUser && (
            <form
              onSubmit={handleCreateUser}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={uName}
                  onChange={(e) => setUName(e.target.value)}
                  placeholder="Full Name *"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-[40px]"
                />
                <input
                  type="tel"
                  required
                  value={uPhone}
                  onChange={(e) => setUPhone(e.target.value)}
                  placeholder="Mobile / WhatsApp *"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono min-h-[40px]"
                />
                <input
                  type="email"
                  value={uEmail}
                  onChange={(e) => setUEmail(e.target.value)}
                  placeholder="Work Email"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-[40px]"
                />
                <select
                  value={uRole}
                  onChange={(e) => setURole(e.target.value as UserRole)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white min-h-[40px]"
                >
                  <option value="salesperson">Sales Executive</option>
                  <option value="admin">Showroom Admin</option>
                </select>
                <input
                  type="text"
                  value={uDesignation}
                  onChange={(e) => setUDesignation(e.target.value)}
                  placeholder="Designation"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-[40px]"
                />
                <input
                  type="number"
                  value={uTarget}
                  onChange={(e) => setUTarget(Math.max(1, Number(e.target.value)))}
                  placeholder="Monthly Unit Target"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono min-h-[40px]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddUser(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium min-h-[38px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold min-h-[38px]"
                >
                  Create User Account
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {users.map((u) => (
              <div
                key={u.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">{u.name}</span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="text-xs font-medium text-slate-600">
                      {u.role === 'admin' ? 'Showroom Admin' : 'Salesperson'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {u.designation} · {u.phone} · {u.email} · Target {u.monthlyTarget} units/mo
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleUserActive(u.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium min-h-[38px] whitespace-nowrap ${
                    u.active
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border border-slate-200'
                  }`}
                >
                  {u.active ? 'Active Account' : 'Deactivated'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SAAS TENANTS & NODE.JS SEPARATE DATABASE PARTITIONS SECTION */}
      {section === 'tenants' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Multi-Company Node.js Database Partitions
              </h2>
              <p className="text-xs text-slate-500">
                Each automobile company maintains its own dedicated Node.js folder under{' '}
                <span className="font-mono text-slate-700">database/companies/&lt;companyId&gt;/</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewCompany((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 min-h-[40px] whitespace-nowrap shrink-0"
            >
              <Building2 className="h-4 w-4" />
              Register Automobile Company
            </button>
          </div>

          {showNewCompany && (
            <form
              onSubmit={handleCreateCompany}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
            >
              <h3 className="text-sm font-semibold text-slate-900">
                Provision New Automobile Company Folder
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  placeholder="Dealership Company Name *"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-[40px]"
                />
                <input
                  type="text"
                  value={cBrand}
                  onChange={(e) => setCBrand(e.target.value)}
                  placeholder="Automobile Brand (e.g. Tata / Kia)"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-[40px]"
                />
                <input
                  type="text"
                  required
                  value={cCity}
                  onChange={(e) => setCCity(e.target.value)}
                  placeholder="City *"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-[40px]"
                />
                <input
                  type="text"
                  value={cAddress}
                  onChange={(e) => setCAddress(e.target.value)}
                  placeholder="Showroom Street Address"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-[40px] sm:col-span-2"
                />
                <input
                  type="text"
                  value={cGstin}
                  onChange={(e) => setCGstin(e.target.value)}
                  placeholder="GSTIN / Tax ID"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono min-h-[40px]"
                />
                <input
                  type="tel"
                  value={cPhone}
                  onChange={(e) => setCPhone(e.target.value)}
                  placeholder="Showroom Phone"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono min-h-[40px]"
                />
                <input
                  type="email"
                  value={cEmail}
                  onChange={(e) => setCEmail(e.target.value)}
                  placeholder="Showroom Email"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-[40px]"
                />
                <div className="flex gap-2">
                  <select
                    value={cCurrency}
                    onChange={(e) => setCCurrency(e.target.value as CurrencyCode)}
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white min-h-[40px]"
                  >
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                  <input
                    type="color"
                    aria-label="Brand accent color"
                    value={cAccent}
                    onChange={(e) => setCAccent(e.target.value)}
                    className="h-[40px] w-14 rounded-lg border border-slate-200 p-1 bg-white cursor-pointer"
                  />
                </div>
                <input
                  type="text"
                  value={cAdminName}
                  onChange={(e) => setCAdminName(e.target.value)}
                  placeholder="Initial Admin Name"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-[40px]"
                />
                <input
                  type="text"
                  value={cSalesName}
                  onChange={(e) => setCSalesName(e.target.value)}
                  placeholder="Initial Salesperson Name"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-[40px]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewCompany(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium min-h-[38px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold min-h-[38px]"
                >
                  Create Isolated Company DB
                </button>
              </div>
            </form>
          )}

          <div className="space-y-3">
            {allCompanies.map((tenant) => {
              const summary = summaries[tenant.id];
              const isActive = tenant.id === company.id;

              return (
                <div
                  key={tenant.id}
                  className={`bg-white border rounded-xl p-5 space-y-3 ${
                    isActive ? 'border-slate-900 ring-1 ring-slate-900' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div
                        className="w-2.5 h-10 rounded-full shrink-0 mt-0.5"
                        style={{ backgroundColor: tenant.accentColor }}
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-bold text-slate-900">{tenant.name}</h3>
                          {isActive && (
                            <span className="text-xs font-semibold text-emerald-700">
                              Active Workspace
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {tenant.brand} · {tenant.city} · Code {tenant.dealerCode} · GSTIN{' '}
                          {tenant.gstin} · Created {formatShortDate(tenant.createdAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {!isActive && (
                        <button
                          type="button"
                          onClick={() => onSwitchCompany(tenant.id)}
                          className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 min-h-[38px]"
                        >
                          Switch to Company
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleExportCompanyPartition(tenant)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[38px]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Export JSON
                      </button>
                      <button
                        type="button"
                        onClick={() => onResetCompanyData(tenant.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 min-h-[38px]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-3 border-t border-slate-100 text-xs tabular-nums">
                    <div className="col-span-2 sm:col-span-2">
                      <span className="text-slate-500 block">Node.js Folder Path</span>
                      <span className="font-mono text-slate-900 truncate block">
                        {summary?.storagePath ?? `database/companies/${tenant.id}/`}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Users</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {summary?.counts.users ?? 0}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Vehicles</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {summary?.counts.vehicles ?? 0}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Enquiries / Quotes</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {summary?.counts.leads ?? 0} / {summary?.counts.quotations ?? 0}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Disk Size</span>
                      <span className="font-mono text-slate-700">
                        {((summary?.byteSize ?? 0) / 1024).toFixed(1)} KB
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

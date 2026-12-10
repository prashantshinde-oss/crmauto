import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarCheck2,
  CarFront,
  ChevronRight,
  Clock,
  FileText,
  Kanban,
  MessageCircle,
  Phone,
  Plus,
  Search,
} from 'lucide-react';
import {
  CompanyTenant,
  CompanyUser,
  FollowUpLog,
  Lead,
  LeadStage,
  Quotation,
  Vehicle,
} from '../types';
import {
  calculateVehicleOnRoad,
  formatCompactPrice,
  formatCurrency,
  formatDateTime,
  isDueToday,
  isOverdue,
  normalizePhoneForWhatsApp,
} from '../utils/formatters';
import { VehicleImage } from './VehicleImage';
import { QuotationWorkspace } from './QuotationWorkspace';

export type SalesTab = 'pipeline' | 'followups' | 'vehicles' | 'quote';

interface SalespersonCrmViewProps {
  company: CompanyTenant;
  currentUser: CompanyUser;
  users: CompanyUser[];
  vehicles: Vehicle[];
  leads: Lead[];
  followUps: FollowUpLog[];
  quotations: Quotation[];
  activeTab: SalesTab;
  onTabChange: (tab: SalesTab) => void;
  onOpenNewEnquiry: () => void;
  onSelectLead: (lead: Lead) => void;
  onSaveQuotation: (quotation: Quotation, linkedLeadId?: string) => void;
  quoteLeadId: string | null;
  quoteVehicleId: string | null;
  onStartQuoteForLead: (lead: Lead) => void;
  onStartQuoteForVehicle: (vehicle: Vehicle) => void;
}

const STAGE_FILTERS: Array<'All' | LeadStage> = [
  'All',
  'New Enquiry',
  'Test Drive',
  'Quote Sent',
  'Negotiation',
  'Booked',
];

function getStageColorClass(stage: LeadStage): string {
  switch (stage) {
    case 'Booked':
      return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    case 'Negotiation':
      return 'text-amber-700 bg-amber-50 border-amber-200';
    case 'Quote Sent':
      return 'text-blue-700 bg-blue-50 border-blue-200';
    case 'Test Drive':
      return 'text-indigo-700 bg-indigo-50 border-indigo-200';
    case 'Lost':
      return 'text-slate-600 bg-slate-100 border-slate-200';
    default:
      return 'text-slate-700 bg-slate-100 border-slate-200';
  }
}

export function SalespersonCrmView({
  company,
  currentUser,
  users,
  vehicles,
  leads,
  followUps,
  quotations,
  activeTab,
  onTabChange,
  onOpenNewEnquiry,
  onSelectLead,
  onSaveQuotation,
  quoteLeadId,
  quoteVehicleId,
  onStartQuoteForLead,
  onStartQuoteForVehicle,
}: SalespersonCrmViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<'All' | LeadStage>('All');
  const [scopeMode, setScopeMode] = useState<'mine' | 'team'>('mine');
  const [budgetCapFilter, setBudgetCapFilter] = useState<'all' | 'under12' | '12to20' | 'over20'>(
    'all'
  );

  const scopedLeads = useMemo(() => {
    const base =
      currentUser.role === 'admin' && scopeMode === 'team'
        ? leads
        : scopeMode === 'team'
          ? leads
          : leads.filter((l) => l.assignedToUserId === currentUser.id);

    return base
      .filter((lead) => {
        const matchesStage = stageFilter === 'All' || lead.stage === stageFilter;
        const q = searchQuery.trim().toLowerCase();
        const matchesQuery =
          !q ||
          lead.customerName.toLowerCase().includes(q) ||
          lead.phone.toLowerCase().includes(q) ||
          (lead.city ?? '').toLowerCase().includes(q);
        return matchesStage && matchesQuery;
      })
      .sort((a, b) => new Date(a.nextFollowUpAt).getTime() - new Date(b.nextFollowUpAt).getTime());
  }, [leads, currentUser, scopeMode, stageFilter, searchQuery]);

  const myLeads = useMemo(
    () =>
      currentUser.role === 'admin'
        ? leads
        : leads.filter((l) => l.assignedToUserId === currentUser.id),
    [leads, currentUser]
  );

  const overdueLeads = useMemo(
    () =>
      myLeads.filter(
        (l) => l.stage !== 'Booked' && l.stage !== 'Lost' && isOverdue(l.nextFollowUpAt)
      ),
    [myLeads]
  );

  const dueTodayLeads = useMemo(
    () =>
      myLeads.filter(
        (l) =>
          l.stage !== 'Booked' &&
          l.stage !== 'Lost' &&
          !isOverdue(l.nextFollowUpAt) &&
          isDueToday(l.nextFollowUpAt)
      ),
    [myLeads]
  );

  const upcomingLeads = useMemo(
    () =>
      myLeads.filter(
        (l) =>
          l.stage !== 'Booked' &&
          l.stage !== 'Lost' &&
          !isOverdue(l.nextFollowUpAt) &&
          !isDueToday(l.nextFollowUpAt)
      ),
    [myLeads]
  );

  const bookedCount = useMemo(
    () => myLeads.filter((l) => l.stage === 'Booked').length,
    [myLeads]
  );

  const filteredVehicles = useMemo(() => {
    return vehicles.filter((v) => {
      const onRoad = calculateVehicleOnRoad(v);
      if (budgetCapFilter === 'under12') return onRoad <= 1200000;
      if (budgetCapFilter === '12to20') return onRoad > 1200000 && onRoad <= 2000000;
      if (budgetCapFilter === 'over20') return onRoad > 2000000;
      return true;
    });
  }, [vehicles, budgetCapFilter]);

  const getUserName = (id: string) => users.find((u) => u.id === id)?.name ?? 'Advisor';
  const getVehicleLabel = (id?: string) => {
    const v = vehicles.find((item) => item.id === id);
    return v ? `${v.brand} ${v.model}` : 'General Enquiry';
  };

  return (
    <div className="pb-24 md:pb-8 space-y-5">
      {/* Tablet Intermediate Sub-nav (768px - 1023px where desktop sidebar is collapsed) */}
      <div className="hidden md:flex lg:hidden items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl p-1.5">
        {[
          { id: 'pipeline' as SalesTab, label: 'Pipeline', icon: Kanban },
          { id: 'followups' as SalesTab, label: 'Follow-ups', icon: CalendarCheck2 },
          { id: 'vehicles' as SalesTab, label: 'Vehicles', icon: CarFront },
          { id: 'quote' as SalesTab, label: 'Quote PDF', icon: FileText },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors min-h-[40px] ${
                active ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* PIPELINE TAB */}
      {activeTab === 'pipeline' && (
        <div className="space-y-5">
          {/* Standard 4-Column Metric Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-xs font-medium text-slate-500">Assigned Enquiries</span>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {myLeads.length}
              </p>
              <span className="text-xs text-slate-500 mt-1 block truncate">
                {currentUser.name}
              </span>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-xs font-medium text-slate-500">Due Follow-ups</span>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {overdueLeads.length + dueTodayLeads.length}
              </p>
              <span
                className={`text-xs mt-1 block ${
                  overdueLeads.length > 0 ? 'text-red-700 font-medium' : 'text-slate-500'
                }`}
              >
                {overdueLeads.length} overdue action
              </span>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-xs font-medium text-slate-500">Quotations Issued</span>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {quotations.filter((q) => q.salespersonId === currentUser.id).length}
              </p>
              <span className="text-xs text-slate-500 mt-1 block">
                PDF & WhatsApp ready
              </span>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-xs font-medium text-slate-500">Bookings vs Target</span>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {bookedCount} / {currentUser.monthlyTarget}
              </p>
              <span className="text-xs text-emerald-700 font-medium mt-1 block">
                Monthly showroom goal
              </span>
            </div>
          </div>

          {/* Search & Filter Toolbar */}
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search customer name, mobile number, or city..."
                  className="w-full rounded-lg border border-slate-200 pl-10 pr-4 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 min-h-[42px]"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
                <button
                  type="button"
                  onClick={() => setScopeMode('mine')}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors min-h-[34px] whitespace-nowrap ${
                    scopeMode === 'mine'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  My Leads
                </button>
                <button
                  type="button"
                  onClick={() => setScopeMode('team')}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors min-h-[34px] whitespace-nowrap ${
                    scopeMode === 'team'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Showroom
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {STAGE_FILTERS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStageFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[34px] ${
                    stageFilter === st
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Enquiry List */}
          {scopedLeads.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <p className="text-base font-semibold text-slate-900">
                No matching showroom enquiries
              </p>
              <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
                Log a new walk-in or phone customer enquiry to track follow-ups and send budget-matched quotations.
              </p>
              <button
                type="button"
                onClick={onOpenNewEnquiry}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-medium min-h-[44px]"
              >
                <Plus className="h-4 w-4" />
                Add Showroom Enquiry
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
              {scopedLeads.map((lead) => {
                const overdue =
                  lead.stage !== 'Booked' &&
                  lead.stage !== 'Lost' &&
                  isOverdue(lead.nextFollowUpAt);

                return (
                  <div
                    key={lead.id}
                    className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3.5 hover:border-slate-300 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectLead(lead)}
                      className="text-left w-full space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h3 className="text-base font-semibold text-slate-900 truncate">
                              {lead.customerName}
                            </h3>
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[11px] font-medium whitespace-nowrap ${getStageColorClass(
                                lead.stage
                              )}`}
                            >
                              {lead.stage}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-1 tabular-nums truncate">
                            {lead.phone} · {getVehicleLabel(lead.interestedVehicleId)} ·{' '}
                            {lead.source}
                          </p>
                        </div>
                        <ChevronRight className="h-5 w-5 text-slate-400 shrink-0 mt-0.5" />
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs pt-1">
                        <span className="font-mono tabular-nums font-semibold text-slate-800">
                          Budget {formatCompactPrice(lead.budgetMin, company.currency)} –{' '}
                          {formatCompactPrice(lead.budgetMax, company.currency)}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="text-slate-600">
                          Advisor: {getUserName(lead.assignedToUserId)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 text-xs tabular-nums">
                        {overdue ? (
                          <span className="inline-flex items-center gap-1.5 text-red-700 font-medium">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            Follow-up overdue ({formatDateTime(lead.nextFollowUpAt)})
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-slate-500">
                            <Clock className="h-3.5 w-3.5 shrink-0" />
                            Next follow-up: {formatDateTime(lead.nextFollowUpAt)}
                          </span>
                        )}
                      </div>
                    </button>

                    <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
                      <a
                        href={`tel:${lead.phone.replace(/\s+/g, '')}`}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[40px]"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        Call
                      </a>
                      <a
                        href={`https://wa.me/${normalizePhoneForWhatsApp(lead.phone)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[40px]"
                      >
                        <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                        WhatsApp
                      </a>
                      <button
                        type="button"
                        onClick={() => onStartQuoteForLead(lead)}
                        className="flex-[1.3] inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 min-h-[40px] whitespace-nowrap"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Quote PDF
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* FOLLOW-UPS TAB */}
      {activeTab === 'followups' && (
        <div className="space-y-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Daily Follow-up Queue</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Prioritized by overdue, today, and upcoming showroom interactions
            </p>
          </div>

          {[
            { title: 'Overdue Action Required', items: overdueLeads, urgent: true },
            { title: 'Due Today', items: dueTodayLeads, urgent: false },
            { title: 'Upcoming Schedule', items: upcomingLeads, urgent: false },
          ].map((group) => (
            <section key={group.title} className="space-y-2.5">
              <h3
                className={`text-sm font-semibold ${
                  group.urgent && group.items.length > 0 ? 'text-red-700' : 'text-slate-800'
                }`}
              >
                {group.title} ({group.items.length})
              </h3>

              {group.items.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs text-slate-500">
                  No enquiries scheduled in this group.
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {group.items.map((lead) => {
                    const lastLog = followUps
                      .filter((f) => f.leadId === lead.id && f.status === 'completed')
                      .sort(
                        (a, b) =>
                          new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime()
                      )[0];

                    return (
                      <div
                        key={lead.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectLead(lead)}
                          className="text-left min-w-0 flex-1 space-y-1"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900 truncate">
                              {lead.customerName}
                            </span>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <span className="text-xs font-medium text-slate-600">{lead.stage}</span>
                          </div>
                          <p className="text-xs text-slate-500 tabular-nums">
                            Scheduled: {formatDateTime(lead.nextFollowUpAt)} ·{' '}
                            {getVehicleLabel(lead.interestedVehicleId)} · Max Budget{' '}
                            {formatCompactPrice(lead.budgetMax, company.currency)}
                          </p>
                          {lastLog && (
                            <p className="text-xs text-slate-600 truncate">
                              Last: {lastLog.channel} — {lastLog.notes}
                            </p>
                          )}
                        </button>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onSelectLead(lead)}
                            className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-800 hover:bg-slate-50 min-h-[40px]"
                          >
                            Log Follow-up
                          </button>
                          <button
                            type="button"
                            onClick={() => onStartQuoteForLead(lead)}
                            className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 min-h-[40px]"
                          >
                            Quote PDF
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ))}
        </div>
      )}

      {/* VEHICLES TAB */}
      {activeTab === 'vehicles' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {company.name} — Vehicle Lineup
              </h2>
              <p className="text-xs text-slate-500">
                Filter models by customer budget to recommend the right variant
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
              {[
                { id: 'all', label: 'All Budgets' },
                { id: 'under12', label: 'Under ₹12L' },
                { id: '12to20', label: '₹12L – ₹20L' },
                { id: 'over20', label: '₹20L+' },
              ].map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBudgetCapFilter(b.id as typeof budgetCapFilter)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap min-h-[34px] ${
                    budgetCapFilter === b.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredVehicles.map((vehicle) => {
              const onRoad = calculateVehicleOnRoad(vehicle);
              return (
                <article
                  key={vehicle.id}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <VehicleImage
                      src={vehicle.imageUrl}
                      alt={`${vehicle.brand} ${vehicle.model}`}
                      modelName={`${vehicle.brand} ${vehicle.model}`}
                      className="w-full h-48"
                    />
                    <div className="p-4 space-y-2.5">
                      <div>
                        <h3 className="text-base font-bold text-slate-900">
                          {vehicle.brand} {vehicle.model}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {vehicle.variant} · {vehicle.fuelType} · {vehicle.transmission}
                        </p>
                      </div>

                      <div className="flex items-baseline justify-between pt-2 border-t border-slate-100 tabular-nums">
                        <div>
                          <span className="text-xs text-slate-500 block">Est. On-Road</span>
                          <span className="text-lg font-bold font-mono text-slate-900">
                            {formatCurrency(onRoad, company.currency)}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-xs text-slate-500 block">Ex-Showroom</span>
                          <span className="text-xs font-mono text-slate-700">
                            {formatCompactPrice(vehicle.exShowroom, company.currency)}
                          </span>
                        </div>
                      </div>

                      <p className="text-xs text-slate-600">
                        {vehicle.highlights.join(' · ')}
                      </p>
                    </div>
                  </div>

                  <div className="px-4 pb-4 flex items-center justify-between gap-3">
                    <span
                      className={`text-xs font-medium ${
                        vehicle.inStockCount > 0 ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {vehicle.inStockCount > 0
                        ? `${vehicle.inStockCount} in showroom stock`
                        : 'Made to order'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onStartQuoteForVehicle(vehicle)}
                      className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 min-h-[40px] whitespace-nowrap"
                    >
                      Quote This Model
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* QUOTE TAB */}
      {activeTab === 'quote' && (
        <QuotationWorkspace
          company={company}
          currentUser={currentUser}
          vehicles={vehicles}
          leads={leads}
          quotations={quotations}
          initialLeadId={quoteLeadId}
          initialVehicleId={quoteVehicleId}
          onSaveQuotation={onSaveQuotation}
        />
      )}

      {/* Mobile Fixed Bottom Thumb-Zone Navigation Bar (<= 64px height) */}
      <nav
        aria-label="Mobile Showroom Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-4 items-center h-16">
          {[
            { id: 'pipeline' as SalesTab, label: 'Pipeline', icon: Kanban },
            { id: 'followups' as SalesTab, label: 'Follow-ups', icon: CalendarCheck2 },
            { id: 'vehicles' as SalesTab, label: 'Vehicles', icon: CarFront },
            { id: 'quote' as SalesTab, label: 'Quote PDF', icon: FileText },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`flex flex-col items-center justify-center min-h-[48px] transition-colors ${
                  active ? 'text-slate-900 font-semibold' : 'text-slate-500'
                }`}
              >
                <Icon
                  className="h-5 w-5"
                  style={active ? { color: company.accentColor } : undefined}
                />
                <span className="text-[11px] tracking-tight mt-1 whitespace-nowrap">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

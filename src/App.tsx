import React, { useCallback, useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  CalendarCheck2,
  CarFront,
  ChevronDown,
  ClipboardList,
  Database,
  FileText,
  Kanban,
  LogOut,
  Menu,
  Plus,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  CompanyDatabasePartition,
  CompanyPartitionSummary,
  CompanyTenant,
  CompanyUser,
  FollowUpLog,
  Lead,
  LeadStage,
  Quotation,
  Vehicle,
} from './types';
import {
  apiAddUser,
  apiAddVehicle,
  apiCreateCompany,
  apiCreateLead,
  apiLogFollowUp,
  apiResetCompany,
  apiSaveQuotation,
  apiToggleUserActive,
  apiUpdateLead,
  apiUpdateVehicleStock,
  fetchCompanies,
  fetchCompanyPartition,
  setAuthToken,
} from './services/apiClient';
import { LoginScreen } from './components/LoginScreen';
import { SalespersonCrmView, SalesTab } from './components/SalespersonCrmView';
import { AdminPanelView, AdminSection } from './components/AdminPanelView';
import { NewEnquiryModal } from './components/NewEnquiryModal';
import { LeadDetailSheet } from './components/LeadDetailSheet';
import { isOverdue } from './utils/formatters';

type ActiveRoute =
  | { group: 'sales'; tab: SalesTab }
  | { group: 'admin'; section: AdminSection };

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export default function App() {
  const [authenticatedUser, setAuthenticatedUser] = useState<CompanyUser | null>(null);
  const [companies, setCompanies] = useState<CompanyTenant[]>([]);
  const [summaries, setSummaries] = useState<Record<string, CompanyPartitionSummary>>({});
  const [activeCompanyId, setActiveCompanyId] = useState<string>('');
  const [partition, setPartition] = useState<CompanyDatabasePartition | null>(null);

  const [loadingWorkspace, setLoadingWorkspace] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [route, setRoute] = useState<ActiveRoute>({ group: 'sales', tab: 'pipeline' });
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const [showNewEnquiry, setShowNewEnquiry] = useState(false);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [quoteLeadId, setQuoteLeadId] = useState<string | null>(null);
  const [quoteVehicleId, setQuoteVehicleId] = useState<string | null>(null);

  const handleLoginSuccess = useCallback(
    async ({
      token,
      company,
      user,
    }: {
      token: string;
      company: CompanyTenant;
      user: CompanyUser;
    }) => {
      setAuthToken(token);
      setAuthenticatedUser(user);
      setActiveCompanyId(company.id);
      setLoadingWorkspace(true);
      setErrorMsg('');

      try {
        const [{ companies: compList, summaries: compSum }, { partition: part, summaries: partSum }] =
          await Promise.all([fetchCompanies(), fetchCompanyPartition(company.id)]);

        setCompanies(compList.length > 0 ? compList : [company]);
        setSummaries(partSum || compSum);
        setPartition(part);
        setRoute(
          user.role === 'admin'
            ? { group: 'admin', section: 'overview' }
            : { group: 'sales', tab: 'pipeline' }
        );
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load showroom workspace.');
      } finally {
        setLoadingWorkspace(false);
      }
    },
    []
  );

  const handleSignOut = useCallback(() => {
    setAuthToken(null);
    setAuthenticatedUser(null);
    setCompanies([]);
    setSummaries({});
    setActiveCompanyId('');
    setPartition(null);
    setSelectedLeadId(null);
    setQuoteLeadId(null);
    setQuoteVehicleId(null);
    setMobileDrawerOpen(false);
    setErrorMsg('');
  }, []);

  const activeCompany = useMemo(
    () => companies.find((c) => c.id === activeCompanyId) ?? companies[0],
    [companies, activeCompanyId]
  );

  const selectedLead = useMemo(
    () => partition?.leads.find((l) => l.id === selectedLeadId) ?? null,
    [partition, selectedLeadId]
  );

  const refreshSummaries = useCallback(async () => {
    try {
      const { companies: list, summaries: sum } = await fetchCompanies();
      setCompanies(list);
      setSummaries(sum);
    } catch {
      // non-fatal background refresh
    }
  }, []);

  const handleSwitchCompany = useCallback(
    async (companyId: string) => {
      if (authenticatedUser?.role !== 'admin') return;
      try {
        setErrorMsg('');
        const { partition: nextPart, summaries: nextSum } =
          await fetchCompanyPartition(companyId);
        setActiveCompanyId(companyId);
        setPartition(nextPart);
        setSummaries(nextSum);
        setSelectedLeadId(null);
        setQuoteLeadId(null);
        setQuoteVehicleId(null);
        setMobileDrawerOpen(false);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to switch company');
      }
    },
    [authenticatedUser?.role]
  );

  const handleCreateLead = async (newLead: Lead) => {
    if (!activeCompany) return;
    try {
      const { lead } = await apiCreateLead(activeCompany.id, newLead);
      setPartition((prev) => (prev ? { ...prev, leads: [lead, ...prev.leads] } : prev));
      void refreshSummaries();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save enquiry');
    }
  };

  const handleUpdateLeadStage = async (leadId: string, stage: LeadStage) => {
    if (!activeCompany) return;
    try {
      const { lead } = await apiUpdateLead(activeCompany.id, leadId, { stage });
      setPartition((prev) =>
        prev
          ? { ...prev, leads: prev.leads.map((l) => (l.id === leadId ? lead : l)) }
          : prev
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update lead stage');
    }
  };

  const handleReassignLead = async (leadId: string, newUserId: string) => {
    if (!activeCompany) return;
    try {
      const { lead } = await apiUpdateLead(activeCompany.id, leadId, {
        assignedToUserId: newUserId,
      });
      setPartition((prev) =>
        prev
          ? { ...prev, leads: prev.leads.map((l) => (l.id === leadId ? lead : l)) }
          : prev
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to reassign lead');
    }
  };

  const handleLogFollowUp = async (log: FollowUpLog, nextFollowUpAt: string) => {
    if (!activeCompany) return;
    try {
      const { followUp, lead } = await apiLogFollowUp(
        activeCompany.id,
        log,
        nextFollowUpAt
      );
      setPartition((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          followUps: [followUp, ...prev.followUps],
          leads: lead ? prev.leads.map((l) => (l.id === lead.id ? lead : l)) : prev.leads,
        };
      });
      void refreshSummaries();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to log follow-up');
    }
  };

  const handleSaveQuotation = async (quotation: Quotation, linkedLeadId?: string) => {
    if (!activeCompany) return;
    try {
      const { quotation: saved, updatedLead } = await apiSaveQuotation(
        activeCompany.id,
        quotation,
        linkedLeadId
      );
      setPartition((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          quotations: [saved, ...prev.quotations],
          leads: updatedLead
            ? prev.leads.map((l) => (l.id === updatedLead.id ? updatedLead : l))
            : prev.leads,
        };
      });
      void refreshSummaries();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save quotation');
    }
  };

  const handleAddVehicle = async (vehicle: Vehicle) => {
    if (!activeCompany) return;
    try {
      const { vehicle: saved } = await apiAddVehicle(activeCompany.id, vehicle);
      setPartition((prev) =>
        prev ? { ...prev, vehicles: [...prev.vehicles, saved] } : prev
      );
      void refreshSummaries();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to add vehicle');
    }
  };

  const handleUpdateVehicleStock = async (vehicleId: string, stock: number) => {
    if (!activeCompany) return;
    try {
      const { vehicle: saved } = await apiUpdateVehicleStock(
        activeCompany.id,
        vehicleId,
        stock
      );
      setPartition((prev) =>
        prev
          ? {
              ...prev,
              vehicles: prev.vehicles.map((v) => (v.id === vehicleId ? saved : v)),
            }
          : prev
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update stock');
    }
  };

  const handleAddUser = async (user: CompanyUser) => {
    if (!activeCompany) return;
    try {
      const { user: saved } = await apiAddUser(activeCompany.id, user);
      setPartition((prev) => (prev ? { ...prev, users: [...prev.users, saved] } : prev));
      void refreshSummaries();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create user');
    }
  };

  const handleToggleUserActive = async (userId: string) => {
    if (!activeCompany) return;
    try {
      const { user: saved } = await apiToggleUserActive(activeCompany.id, userId);
      setPartition((prev) =>
        prev
          ? {
              ...prev,
              users: prev.users.map((u) => (u.id === userId ? saved : u)),
            }
          : prev
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update user');
    }
  };

  const handleProvisionCompany = async (
    newCompany: CompanyTenant,
    adminUser: CompanyUser,
    salesUser: CompanyUser,
    starterVehicles: Vehicle[]
  ) => {
    try {
      const result = await apiCreateCompany({
        company: newCompany,
        adminUser,
        salesUser,
        starterVehicles,
      });
      setCompanies((prev) => [...prev, result.company]);
      setSummaries(result.summaries);
      setActiveCompanyId(result.company.id);
      setPartition(result.partition);
      setRoute({ group: 'admin', section: 'tenants' });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to provision company');
    }
  };

  const handleResetCompanyData = async (companyId: string) => {
    try {
      const { partition: restored, summaries: nextSum } = await apiResetCompany(companyId);
      setSummaries(nextSum);
      if (companyId === activeCompany?.id) {
        setPartition(restored);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to reset company partition');
    }
  };

  const handleStartQuoteForLead = (lead: Lead) => {
    setSelectedLeadId(null);
    setQuoteLeadId(lead.id);
    setQuoteVehicleId(lead.interestedVehicleId ?? null);
    setRoute({ group: 'sales', tab: 'quote' });
  };

  const handleStartQuoteForVehicle = (vehicle: Vehicle) => {
    setQuoteLeadId(null);
    setQuoteVehicleId(vehicle.id);
    setRoute({ group: 'sales', tab: 'quote' });
  };

  const overdueCount = useMemo(() => {
    if (!partition || !authenticatedUser) return 0;
    const scoped =
      authenticatedUser.role === 'admin'
        ? partition.leads
        : partition.leads.filter((l) => l.assignedToUserId === authenticatedUser.id);
    return scoped.filter(
      (l) => l.stage !== 'Booked' && l.stage !== 'Lost' && isOverdue(l.nextFollowUpAt)
    ).length;
  }, [partition, authenticatedUser]);

  const activePageTitle = useMemo(() => {
    if (route.group === 'sales') {
      switch (route.tab) {
        case 'pipeline':
          return 'Enquiry Pipeline';
        case 'followups':
          return 'Follow-up Queue';
        case 'vehicles':
          return 'Showroom Vehicles';
        case 'quote':
          return 'Budget Quote & PDF';
      }
    } else {
      switch (route.section) {
        case 'overview':
          return 'Executive Overview';
        case 'leads':
          return 'All Company Enquiries';
        case 'vehicles':
          return 'Vehicle Inventory Master';
        case 'team':
          return 'Sales Team & Access';
        case 'tenants':
          return 'Companies & Database';
      }
    }
  }, [route]);

  // Show proper Login Screen when unauthenticated
  if (!authenticatedUser) {
    return <LoginScreen onLoginSuccess={handleLoginSuccess} />;
  }

  if (loadingWorkspace || !activeCompany || !partition) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="h-5 w-40 bg-slate-200 rounded animate-pulse" />
          <div className="h-4 w-64 bg-slate-100 rounded animate-pulse" />
          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="h-20 bg-slate-100 rounded-xl animate-pulse" />
            <div className="h-20 bg-slate-100 rounded-xl animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  const isAdmin = authenticatedUser.role === 'admin';

  const salesNavItems: Array<{
    id: SalesTab;
    label: string;
    icon: React.ElementType;
    badge?: number;
  }> = [
    { id: 'pipeline', label: 'Enquiry Pipeline', icon: Kanban, badge: partition.leads.length },
    { id: 'followups', label: 'Follow-up Queue', icon: CalendarCheck2, badge: overdueCount },
    { id: 'vehicles', label: 'Vehicle Lineup', icon: CarFront },
    { id: 'quote', label: 'Budget Quote & PDF', icon: FileText },
  ];

  const adminNavItems: Array<{ id: AdminSection; label: string; icon: React.ElementType }> = [
    { id: 'overview', label: 'Executive Overview', icon: BarChart3 },
    { id: 'leads', label: 'All Enquiries', icon: ClipboardList },
    { id: 'vehicles', label: 'Vehicle Master', icon: CarFront },
    { id: 'team', label: 'Sales Team', icon: Users },
    { id: 'tenants', label: 'Companies & Database', icon: Database },
  ];

  const renderSidebarInner = () => (
    <div className="flex flex-col h-full bg-[#0F172A] text-slate-100 border-r border-slate-800">
      {/* Brand Header */}
      <div className="h-13 px-4 flex items-center justify-between border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-2.5">
          <span
            className="w-2.5 h-5 rounded-xs shrink-0"
            style={{ backgroundColor: activeCompany.accentColor }}
          />
          <span className="text-base font-bold tracking-tight text-white font-display whitespace-nowrap">
            AutoPulse CRM
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Dealership Workspace Card */}
      <div className="p-3 border-b border-slate-800">
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400 mb-1">
            <Building2 className="h-3.5 w-3.5 shrink-0" />
            <span>Dealership Workspace</span>
          </div>
          {isAdmin && companies.length > 1 ? (
            <div className="relative flex items-center">
              <select
                aria-label="Select Automobile Company"
                value={activeCompany.id}
                onChange={(e) => handleSwitchCompany(e.target.value)}
                className="w-full appearance-none bg-transparent pr-5 py-0.5 text-xs font-bold text-white focus:outline-none cursor-pointer truncate"
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id} className="bg-slate-900 text-white">
                    {c.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400 pointer-events-none shrink-0" />
            </div>
          ) : (
            <p className="text-xs font-bold text-white truncate">{activeCompany.name}</p>
          )}
          <p className="text-[11px] text-slate-400 mt-0.5 truncate">
            {activeCompany.brand} · {activeCompany.city}
          </p>
        </div>
      </div>

      {/* Navigation Groups */}
      <div className="flex-1 overflow-y-auto p-3 space-y-5">
        <div>
          <p className="px-2.5 mb-1.5 text-[11px] font-semibold text-slate-400 tracking-wide">
            Showroom Sales
          </p>
          <div className="space-y-0.5">
            {salesNavItems.map((item) => {
              const Icon = item.icon;
              const active = route.group === 'sales' && route.tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setRoute({ group: 'sales', tab: item.id });
                    setMobileDrawerOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors min-h-[38px] ${
                    active
                      ? 'bg-white/12 text-white'
                      : 'text-slate-300 hover:bg-white/6 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon
                      className="h-4 w-4 shrink-0"
                      style={active ? { color: activeCompany.accentColor } : undefined}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        item.id === 'followups'
                          ? 'text-rose-400 font-semibold'
                          : active
                            ? 'text-white'
                            : 'text-slate-400'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {isAdmin && (
          <div>
            <p className="px-2.5 mb-1.5 text-[11px] font-semibold text-slate-400 tracking-wide">
              Dealership Admin
            </p>
            <div className="space-y-0.5">
              {adminNavItems.map((item) => {
                const Icon = item.icon;
                const active = route.group === 'admin' && route.section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setRoute({ group: 'admin', section: item.id });
                      setMobileDrawerOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors min-h-[38px] ${
                      active
                        ? 'bg-white/12 text-white'
                        : 'text-slate-300 hover:bg-white/6 hover:text-white'
                    }`}
                  >
                    <Icon
                      className="h-4 w-4 shrink-0"
                      style={active ? { color: activeCompany.accentColor } : undefined}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Authenticated User Profile & Sign Out */}
      <div className="p-3 border-t border-slate-800 bg-slate-950/50 shrink-0 space-y-2.5">
        <div className="flex items-center gap-2.5">
          <div
            className="w-8 h-8 rounded-lg text-white text-xs font-bold flex items-center justify-center shrink-0"
            style={{ backgroundColor: activeCompany.accentColor }}
          >
            {getInitials(authenticatedUser.name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white truncate">{authenticatedUser.name}</p>
            <p className="text-[11px] text-slate-400 truncate flex items-center gap-1">
              {isAdmin ? (
                <ShieldCheck className="h-3 w-3 shrink-0" />
              ) : (
                <UserCheck className="h-3 w-3 shrink-0" />
              )}
              <span>{authenticatedUser.designation}</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors min-h-[36px]"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign Out / Switch User</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-slate-900 flex">
      {/* Desktop Fixed Obsidian Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0">
        <div className="fixed top-0 left-0 bottom-0 w-60 z-30">{renderSidebarInner()}</div>
      </aside>

      {/* Mobile Slide-over Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="relative w-64 max-w-[82vw] h-full z-10">{renderSidebarInner()}</div>
        </div>
      )}

      {/* Right Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header Bar */}
        <header className="sticky top-0 z-30 h-13 bg-white/95 backdrop-blur-md border-b border-slate-200/90 px-4 sm:px-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open menu"
              className="lg:hidden min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex items-center gap-2 text-sm">
              <span className="hidden sm:inline text-slate-500 truncate max-w-[200px]">
                {activeCompany.name}
              </span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <h1 className="font-semibold text-slate-900 truncate font-display">
                {activePageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {route.group === 'sales' ? (
              <button
                type="button"
                onClick={() => setShowNewEnquiry(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition-opacity hover:opacity-95 whitespace-nowrap shrink-0 min-h-[36px]"
                style={{ backgroundColor: activeCompany.accentColor }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Enquiry</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setRoute({ group: 'sales', tab: 'pipeline' })}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 whitespace-nowrap shrink-0 min-h-[36px]"
              >
                Open Sales CRM
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-3.5 sm:px-5 pt-4 sm:pt-5">
          {errorMsg && (
            <div className="mb-4 flex items-center justify-between gap-3 bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-xs text-red-800">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg('')}
                className="font-semibold underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {route.group === 'sales' ? (
            <SalespersonCrmView
              company={activeCompany}
              currentUser={authenticatedUser}
              users={partition.users}
              vehicles={partition.vehicles}
              leads={partition.leads}
              followUps={partition.followUps}
              quotations={partition.quotations}
              activeTab={route.tab}
              onTabChange={(tab) => setRoute({ group: 'sales', tab })}
              onOpenNewEnquiry={() => setShowNewEnquiry(true)}
              onSelectLead={(lead) => setSelectedLeadId(lead.id)}
              onSaveQuotation={handleSaveQuotation}
              quoteLeadId={quoteLeadId}
              quoteVehicleId={quoteVehicleId}
              onStartQuoteForLead={handleStartQuoteForLead}
              onStartQuoteForVehicle={handleStartQuoteForVehicle}
            />
          ) : (
            <AdminPanelView
              section={route.section}
              onSectionChange={(section) => setRoute({ group: 'admin', section })}
              company={activeCompany}
              allCompanies={companies}
              summaries={summaries}
              partition={partition}
              onSwitchCompany={handleSwitchCompany}
              onReassignLead={handleReassignLead}
              onUpdateLeadStage={handleUpdateLeadStage}
              onAddVehicle={handleAddVehicle}
              onUpdateVehicleStock={handleUpdateVehicleStock}
              onAddUser={handleAddUser}
              onToggleUserActive={handleToggleUserActive}
              onProvisionCompany={handleProvisionCompany}
              onResetCompanyData={handleResetCompanyData}
            />
          )}
        </main>
      </div>

      {/* Modals & Drawers */}
      <NewEnquiryModal
        open={showNewEnquiry}
        onClose={() => setShowNewEnquiry(false)}
        company={activeCompany}
        currentUser={authenticatedUser}
        salesTeam={partition.users}
        vehicles={partition.vehicles}
        onCreateLead={handleCreateLead}
      />

      <LeadDetailSheet
        lead={selectedLead}
        onClose={() => setSelectedLeadId(null)}
        company={activeCompany}
        currentUser={authenticatedUser}
        users={partition.users}
        vehicles={partition.vehicles}
        followUps={partition.followUps}
        quotations={partition.quotations}
        onUpdateStage={handleUpdateLeadStage}
        onLogFollowUp={handleLogFollowUp}
        onOpenQuoteForLead={handleStartQuoteForLead}
      />
    </div>
  );
}

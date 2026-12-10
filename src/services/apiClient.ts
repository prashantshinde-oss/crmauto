import {
  CompanyDatabasePartition,
  CompanyPartitionSummary,
  CompanyTenant,
  CompanyUser,
  FollowUpLog,
  Lead,
  LeadStage,
  Quotation,
  UserRole,
  Vehicle,
} from '../types';

export interface LoginDirectoryCompany {
  id: string;
  name: string;
  brand: string;
  city: string;
  accentColor: string;
  currency: CompanyTenant['currency'];
  staffHints: Array<{
    id: string;
    name: string;
    email: string;
    role: UserRole;
    designation: string;
  }>;
}

let inMemoryAuthToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryAuthToken;
}

async function apiRequest<T>(url: string, options?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options?.headers as Record<string, string>) ?? {}),
  };

  if (inMemoryAuthToken) {
    headers.Authorization = `Bearer ${inMemoryAuthToken}`;
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export function fetchLoginDirectory() {
  return apiRequest<{ companies: LoginDirectoryCompany[] }>('/api/auth/directory');
}

export function apiLogin(payload: { companyId: string; email: string; pin: string }) {
  return apiRequest<{
    token: string;
    company: CompanyTenant;
    user: CompanyUser;
  }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchCompanies() {
  return apiRequest<{
    companies: CompanyTenant[];
    summaries: Record<string, CompanyPartitionSummary>;
  }>('/api/companies');
}

export function fetchCompanyPartition(companyId: string) {
  return apiRequest<{
    partition: CompanyDatabasePartition;
    summaries: Record<string, CompanyPartitionSummary>;
  }>(`/api/companies/${encodeURIComponent(companyId)}/partition`);
}

export function apiCreateCompany(payload: {
  company: CompanyTenant;
  adminUser: CompanyUser;
  salesUser: CompanyUser;
  starterVehicles: Vehicle[];
}) {
  return apiRequest<{
    company: CompanyTenant;
    partition: CompanyDatabasePartition;
    summaries: Record<string, CompanyPartitionSummary>;
  }>('/api/companies', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function apiResetCompany(companyId: string) {
  return apiRequest<{
    partition: CompanyDatabasePartition;
    summaries: Record<string, CompanyPartitionSummary>;
  }>(`/api/companies/${encodeURIComponent(companyId)}/reset`, {
    method: 'POST',
  });
}

export function apiCreateLead(companyId: string, lead: Lead) {
  return apiRequest<{ lead: Lead }>(
    `/api/companies/${encodeURIComponent(companyId)}/leads`,
    {
      method: 'POST',
      body: JSON.stringify(lead),
    }
  );
}

export function apiUpdateLead(
  companyId: string,
  leadId: string,
  patch: { stage?: LeadStage; assignedToUserId?: string; nextFollowUpAt?: string }
) {
  return apiRequest<{ lead: Lead }>(
    `/api/companies/${encodeURIComponent(companyId)}/leads/${encodeURIComponent(leadId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }
  );
}

export function apiLogFollowUp(
  companyId: string,
  log: FollowUpLog,
  nextFollowUpAt: string
) {
  return apiRequest<{ followUp: FollowUpLog; lead: Lead | null }>(
    `/api/companies/${encodeURIComponent(companyId)}/followups`,
    {
      method: 'POST',
      body: JSON.stringify({ log, nextFollowUpAt }),
    }
  );
}

export function apiSaveQuotation(
  companyId: string,
  quotation: Quotation,
  linkedLeadId?: string
) {
  return apiRequest<{ quotation: Quotation; updatedLead: Lead | null }>(
    `/api/companies/${encodeURIComponent(companyId)}/quotations`,
    {
      method: 'POST',
      body: JSON.stringify({ quotation, linkedLeadId }),
    }
  );
}

export function apiAddVehicle(companyId: string, vehicle: Vehicle) {
  return apiRequest<{ vehicle: Vehicle }>(
    `/api/companies/${encodeURIComponent(companyId)}/vehicles`,
    {
      method: 'POST',
      body: JSON.stringify(vehicle),
    }
  );
}

export function apiUpdateVehicleStock(
  companyId: string,
  vehicleId: string,
  inStockCount: number
) {
  return apiRequest<{ vehicle: Vehicle }>(
    `/api/companies/${encodeURIComponent(companyId)}/vehicles/${encodeURIComponent(vehicleId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ inStockCount }),
    }
  );
}

export function apiAddUser(companyId: string, user: CompanyUser) {
  return apiRequest<{ user: CompanyUser }>(
    `/api/companies/${encodeURIComponent(companyId)}/users`,
    {
      method: 'POST',
      body: JSON.stringify(user),
    }
  );
}

export function apiToggleUserActive(companyId: string, userId: string) {
  return apiRequest<{ user: CompanyUser }>(
    `/api/companies/${encodeURIComponent(companyId)}/users/${encodeURIComponent(userId)}`,
    {
      method: 'PATCH',
    }
  );
}

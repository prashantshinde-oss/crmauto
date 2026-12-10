import crypto from 'node:crypto';
import {
  getCompanyPartition,
  getCompanyPartitionSummary,
  initDatabase,
  listCompanies,
  provisionCompanyPartition,
  readCollection,
  resetCompanyPartition,
  writeCollection,
} from './companyStore.ts';
import {
  assertSafeId,
  sanitizePositiveNumber,
  sanitizeString,
  VALID_STAGES,
  type BodyType,
  type CompanyDatabasePartition,
  type CompanyPartitionSummary,
  type CompanyTenant,
  type CompanyUser,
  type FollowUpChannel,
  type FollowUpLog,
  type FuelType,
  type Lead,
  type LeadSource,
  type LeadStage,
  type Quotation,
  type Vehicle,
} from './schema.ts';

export * from './schema.ts';
export { initDatabase, listCompanies, resetCompanyPartition };

const VALID_SOURCES: readonly LeadSource[] = [
  'Showroom Walk-in',
  'Website',
  'Phone Call',
  'Referral',
  'WhatsApp Campaign',
];

const VALID_CHANNELS: readonly FollowUpChannel[] = [
  'Call',
  'WhatsApp',
  'Showroom Visit',
  'Test Drive',
];

const VALID_BODY_TYPES: readonly BodyType[] = ['SUV', 'Sedan', 'Hatchback', 'MPV', 'EV'];
const VALID_FUELS: readonly FuelType[] = ['Petrol', 'Diesel', 'Electric', 'Hybrid', 'CNG'];
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function sanitizeImageUrl(url: unknown): string {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (trimmed.startsWith('/src/assets/images/')) return trimmed.slice(0, 200);
  return '';
}

export function stripUserSecret(user: CompanyUser): CompanyUser {
  return {
    ...user,
    pin: '',
  };
}

export function getPublicCompanyPartition(companyId: string): CompanyDatabasePartition {
  const part = getCompanyPartition(companyId);
  return {
    ...part,
    users: part.users.map(stripUserSecret),
  };
}

function sanitizeUserRecord(
  companyId: string,
  user: Partial<CompanyUser>,
  fallbackId: string
): CompanyUser {
  return {
    id: assertSafeId(user.id || fallbackId, 'userId'),
    companyId,
    name: sanitizeString(user.name, 100, 'Team Member'),
    email: sanitizeString(user.email, 120),
    phone: sanitizeString(user.phone, 40),
    role: user.role === 'admin' ? 'admin' : 'salesperson',
    designation: sanitizeString(user.designation, 80, 'Sales Executive'),
    monthlyTarget: Math.max(1, Math.floor(sanitizePositiveNumber(user.monthlyTarget, 10))),
    active: user.active !== false,
    pin: sanitizeString(user.pin, 8, '1234'),
  };
}

function sanitizeVehicleRecord(
  companyId: string,
  vehicle: Partial<Vehicle>,
  fallbackId: string
): Vehicle {
  return {
    id: assertSafeId(vehicle.id || fallbackId, 'vehicleId'),
    companyId,
    brand: sanitizeString(vehicle.brand, 60, 'Auto'),
    model: sanitizeString(vehicle.model, 80, 'Model'),
    variant: sanitizeString(vehicle.variant, 80, 'Standard'),
    bodyType: VALID_BODY_TYPES.includes(vehicle.bodyType as BodyType)
      ? (vehicle.bodyType as BodyType)
      : 'SUV',
    fuelType: VALID_FUELS.includes(vehicle.fuelType as FuelType)
      ? (vehicle.fuelType as FuelType)
      : 'Petrol',
    transmission: sanitizeString(vehicle.transmission, 40, 'Automatic'),
    exShowroom: sanitizePositiveNumber(vehicle.exShowroom),
    rtoCharges: sanitizePositiveNumber(vehicle.rtoCharges),
    insurance: sanitizePositiveNumber(vehicle.insurance),
    accessoriesPack: sanitizePositiveNumber(vehicle.accessoriesPack),
    extendedWarranty: sanitizePositiveNumber(vehicle.extendedWarranty),
    colors: Array.isArray(vehicle.colors)
      ? vehicle.colors.slice(0, 12).map((c) => sanitizeString(c, 40)).filter(Boolean)
      : ['Pearl White'],
    inStockCount: Math.floor(sanitizePositiveNumber(vehicle.inStockCount)),
    imageUrl: sanitizeImageUrl(vehicle.imageUrl),
    highlights: Array.isArray(vehicle.highlights)
      ? vehicle.highlights.slice(0, 8).map((h) => sanitizeString(h, 80)).filter(Boolean)
      : [],
  };
}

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
    role: CompanyUser['role'];
    designation: string;
  }>;
}

export function getLoginDirectory(): LoginDirectoryCompany[] {
  const companies = listCompanies();
  return companies.map((c) => {
    const users = readCollection<CompanyUser>(c.id, 'users').filter((u) => u.active);
    return {
      id: c.id,
      name: c.name,
      brand: c.brand,
      city: c.city,
      accentColor: c.accentColor,
      currency: c.currency,
      staffHints: users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        designation: u.designation,
      })),
    };
  });
}

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyCompanyUserLogin(
  companyId: string,
  email: string,
  pin: string
): { company: CompanyTenant; user: CompanyUser } | null {
  const safeCompanyId = assertSafeId(companyId, 'companyId');
  const companies = listCompanies();
  const company = companies.find((c) => c.id === safeCompanyId);
  if (!company) return null;

  const cleanEmail = sanitizeString(email, 120).toLowerCase();
  const cleanPin = sanitizeString(pin, 16);
  if (!cleanEmail || !cleanPin) return null;

  const users = readCollection<CompanyUser>(safeCompanyId, 'users');
  const matched = users.find(
    (u) => u.active && u.email.toLowerCase() === cleanEmail && timingSafeMatch(u.pin, cleanPin)
  );

  if (!matched) return null;
  return {
    company,
    user: stripUserSecret(matched),
  };
}

export function listCompanySummaries(): Record<string, CompanyPartitionSummary> {
  const companies = listCompanies();
  const summaries: Record<string, CompanyPartitionSummary> = {};
  for (const company of companies) {
    summaries[company.id] = getCompanyPartitionSummary(company.id);
  }
  return summaries;
}

export function createCompanyLead(companyId: string, payload: Partial<Lead>): Lead {
  const safeCompanyId = assertSafeId(companyId, 'companyId');
  getCompanyPartition(safeCompanyId);

  const nowIso = new Date().toISOString();
  const customerName = sanitizeString(payload.customerName, 120);
  const phone = sanitizeString(payload.phone, 40);
  if (!customerName || !phone) {
    throw new Error('Customer name and phone are required');
  }

  const lead: Lead = {
    id: assertSafeId(payload.id || `lead_${Date.now().toString(36)}`, 'leadId'),
    companyId: safeCompanyId,
    customerName,
    phone,
    email: sanitizeString(payload.email, 120) || undefined,
    city: sanitizeString(payload.city, 80) || undefined,
    budgetMin: sanitizePositiveNumber(payload.budgetMin, 0),
    budgetMax: sanitizePositiveNumber(payload.budgetMax, 0),
    preferredBodyType: sanitizeString(payload.preferredBodyType, 40) || undefined,
    preferredFuel: sanitizeString(payload.preferredFuel, 40) || undefined,
    interestedVehicleId: payload.interestedVehicleId
      ? assertSafeId(payload.interestedVehicleId, 'vehicleId')
      : undefined,
    stage: VALID_STAGES.includes(payload.stage as LeadStage)
      ? (payload.stage as LeadStage)
      : 'New Enquiry',
    source: VALID_SOURCES.includes(payload.source as LeadSource)
      ? (payload.source as LeadSource)
      : 'Showroom Walk-in',
    assignedToUserId: assertSafeId(payload.assignedToUserId, 'assignedToUserId'),
    nextFollowUpAt: sanitizeString(payload.nextFollowUpAt, 64) || nowIso,
    notes: sanitizeString(payload.notes, 1000, 'Showroom enquiry logged.'),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const leads = readCollection<Lead>(safeCompanyId, 'leads');
  const updated = [lead, ...leads];
  writeCollection(safeCompanyId, 'leads', updated);
  return lead;
}

export function updateCompanyLead(
  companyId: string,
  leadId: string,
  patch: { stage?: LeadStage; assignedToUserId?: string; nextFollowUpAt?: string }
): Lead {
  const safeCompanyId = assertSafeId(companyId, 'companyId');
  const safeLeadId = assertSafeId(leadId, 'leadId');
  const leads = readCollection<Lead>(safeCompanyId, 'leads');
  const idx = leads.findIndex((l) => l.id === safeLeadId);
  if (idx === -1) {
    throw new Error('Lead not found in this company database');
  }

  const existing = leads[idx];
  const updatedLead: Lead = {
    ...existing,
    stage:
      patch.stage && VALID_STAGES.includes(patch.stage) ? patch.stage : existing.stage,
    assignedToUserId: patch.assignedToUserId
      ? assertSafeId(patch.assignedToUserId, 'assignedToUserId')
      : existing.assignedToUserId,
    nextFollowUpAt: patch.nextFollowUpAt
      ? sanitizeString(patch.nextFollowUpAt, 64, existing.nextFollowUpAt)
      : existing.nextFollowUpAt,
    updatedAt: new Date().toISOString(),
  };

  leads[idx] = updatedLead;
  writeCollection(safeCompanyId, 'leads', leads);
  return updatedLead;
}

export function addCompanyFollowUp(
  companyId: string,
  log: FollowUpLog,
  nextFollowUpAt: string
): { followUp: FollowUpLog; lead: Lead | null } {
  const safeCompanyId = assertSafeId(companyId, 'companyId');
  const cleanLog: FollowUpLog = {
    id: assertSafeId(log.id || `fu_${Date.now().toString(36)}`, 'followUpId'),
    companyId: safeCompanyId,
    leadId: assertSafeId(log.leadId, 'leadId'),
    userId: assertSafeId(log.userId, 'userId'),
    scheduledAt: sanitizeString(log.scheduledAt, 64) || new Date().toISOString(),
    completedAt: sanitizeString(log.completedAt, 64) || new Date().toISOString(),
    channel: VALID_CHANNELS.includes(log.channel) ? log.channel : 'Call',
    outcome: sanitizeString(log.outcome, 80) as FollowUpLog['outcome'],
    notes: sanitizeString(log.notes, 1000),
    status: log.status === 'pending' ? 'pending' : 'completed',
  };

  const followUps = readCollection<FollowUpLog>(safeCompanyId, 'followups');
  writeCollection(safeCompanyId, 'followups', [cleanLog, ...followUps]);

  const leads = readCollection<Lead>(safeCompanyId, 'leads');
  const idx = leads.findIndex((l) => l.id === cleanLog.leadId);
  let updatedLead: Lead | null = null;
  if (idx !== -1) {
    updatedLead = {
      ...leads[idx],
      nextFollowUpAt: sanitizeString(nextFollowUpAt, 64, leads[idx].nextFollowUpAt),
      updatedAt: new Date().toISOString(),
    };
    leads[idx] = updatedLead;
    writeCollection(safeCompanyId, 'leads', leads);
  }

  return { followUp: cleanLog, lead: updatedLead };
}

export function addCompanyQuotation(
  companyId: string,
  quotation: Quotation,
  linkedLeadId?: string
): { quotation: Quotation; updatedLead: Lead | null } {
  const safeCompanyId = assertSafeId(companyId, 'companyId');
  const cleanQuote: Quotation = {
    id: assertSafeId(quotation.id || `qt_${Date.now().toString(36)}`, 'quotationId'),
    quotationNumber: sanitizeString(quotation.quotationNumber, 48, `QT-${Date.now()}`),
    companyId: safeCompanyId,
    leadId: sanitizeString(quotation.leadId, 64, 'walkin'),
    customerName: sanitizeString(quotation.customerName, 120),
    customerPhone: sanitizeString(quotation.customerPhone, 40),
    customerBudgetMax: sanitizePositiveNumber(quotation.customerBudgetMax),
    salespersonId: assertSafeId(quotation.salespersonId, 'salespersonId'),
    salespersonName: sanitizeString(quotation.salespersonName, 100),
    salespersonPhone: sanitizeString(quotation.salespersonPhone, 40),
    vehicleId: sanitizeString(quotation.vehicleId, 64),
    vehicleName: sanitizeString(quotation.vehicleName, 120),
    variant: sanitizeString(quotation.variant, 80),
    selectedColor: sanitizeString(quotation.selectedColor, 60),
    fuelType: sanitizeString(quotation.fuelType, 30),
    transmission: sanitizeString(quotation.transmission, 40),
    exShowroom: sanitizePositiveNumber(quotation.exShowroom),
    rtoCharges: sanitizePositiveNumber(quotation.rtoCharges),
    insurance: sanitizePositiveNumber(quotation.insurance),
    accessoriesPack: sanitizePositiveNumber(quotation.accessoriesPack),
    extendedWarranty: sanitizePositiveNumber(quotation.extendedWarranty),
    discount: sanitizePositiveNumber(quotation.discount),
    exchangeBonus: sanitizePositiveNumber(quotation.exchangeBonus),
    onRoadPrice: sanitizePositiveNumber(quotation.onRoadPrice),
    downPayment: sanitizePositiveNumber(quotation.downPayment),
    loanAmount: sanitizePositiveNumber(quotation.loanAmount),
    interestRate: sanitizePositiveNumber(quotation.interestRate),
    tenureMonths: Math.max(1, Math.floor(sanitizePositiveNumber(quotation.tenureMonths, 60))),
    monthlyEmi: sanitizePositiveNumber(quotation.monthlyEmi),
    validUntil: sanitizeString(quotation.validUntil, 64),
    notes: sanitizeString(quotation.notes, 1000),
    sharedViaWhatsApp: Boolean(quotation.sharedViaWhatsApp),
    createdAt: sanitizeString(quotation.createdAt, 64) || new Date().toISOString(),
  };

  const quotes = readCollection<Quotation>(safeCompanyId, 'quotations');
  writeCollection(safeCompanyId, 'quotations', [cleanQuote, ...quotes]);

  let updatedLead: Lead | null = null;
  if (linkedLeadId) {
    const safeLeadId = assertSafeId(linkedLeadId, 'linkedLeadId');
    const leads = readCollection<Lead>(safeCompanyId, 'leads');
    const idx = leads.findIndex((l) => l.id === safeLeadId);
    if (idx !== -1 && (leads[idx].stage === 'New Enquiry' || leads[idx].stage === 'Test Drive')) {
      updatedLead = {
        ...leads[idx],
        stage: 'Quote Sent',
        updatedAt: new Date().toISOString(),
      };
      leads[idx] = updatedLead;
      writeCollection(safeCompanyId, 'leads', leads);
    }
  }

  return { quotation: cleanQuote, updatedLead };
}

export function addCompanyVehicle(companyId: string, vehicle: Vehicle): Vehicle {
  const safeCompanyId = assertSafeId(companyId, 'companyId');
  const cleanVehicle = sanitizeVehicleRecord(
    safeCompanyId,
    vehicle,
    `veh_${Date.now().toString(36)}`
  );
  const vehicles = readCollection<Vehicle>(safeCompanyId, 'vehicles');
  writeCollection(safeCompanyId, 'vehicles', [...vehicles, cleanVehicle]);
  return cleanVehicle;
}

export function updateCompanyVehicleStock(
  companyId: string,
  vehicleId: string,
  inStockCount: number
): Vehicle {
  const safeCompanyId = assertSafeId(companyId, 'companyId');
  const safeVehicleId = assertSafeId(vehicleId, 'vehicleId');
  const vehicles = readCollection<Vehicle>(safeCompanyId, 'vehicles');
  const idx = vehicles.findIndex((v) => v.id === safeVehicleId);
  if (idx === -1) {
    throw new Error('Vehicle not found');
  }
  vehicles[idx] = {
    ...vehicles[idx],
    inStockCount: Math.max(0, Math.floor(sanitizePositiveNumber(inStockCount))),
  };
  writeCollection(safeCompanyId, 'vehicles', vehicles);
  return vehicles[idx];
}

export function addCompanyUser(companyId: string, user: CompanyUser): CompanyUser {
  const safeCompanyId = assertSafeId(companyId, 'companyId');
  const cleanUser = sanitizeUserRecord(safeCompanyId, user, `usr_${Date.now().toString(36)}`);
  const users = readCollection<CompanyUser>(safeCompanyId, 'users');
  writeCollection(safeCompanyId, 'users', [...users, cleanUser]);
  return stripUserSecret(cleanUser);
}

export function toggleCompanyUser(companyId: string, userId: string): CompanyUser {
  const safeCompanyId = assertSafeId(companyId, 'companyId');
  const safeUserId = assertSafeId(userId, 'userId');
  const users = readCollection<CompanyUser>(safeCompanyId, 'users');
  const idx = users.findIndex((u) => u.id === safeUserId);
  if (idx === -1) {
    throw new Error('User not found');
  }
  users[idx] = { ...users[idx], active: !users[idx].active };
  writeCollection(safeCompanyId, 'users', users);
  return stripUserSecret(users[idx]);
}

export function createNewCompanyTenant(
  company: CompanyTenant,
  adminUser: CompanyUser,
  salesUser: CompanyUser,
  starterVehicles: Vehicle[]
): { company: CompanyTenant; partition: CompanyDatabasePartition } {
  const safeId = assertSafeId(company.id, 'companyId');
  const cleanCompany: CompanyTenant = {
    id: safeId,
    name: sanitizeString(company.name, 120),
    brand: sanitizeString(company.brand, 80),
    city: sanitizeString(company.city, 80),
    address: sanitizeString(company.address, 240),
    phone: sanitizeString(company.phone, 40),
    email: sanitizeString(company.email, 120),
    gstin: sanitizeString(company.gstin, 30),
    dealerCode: sanitizeString(company.dealerCode, 30),
    accentColor: HEX_COLOR_RE.test(company.accentColor) ? company.accentColor : '#1D4ED8',
    currency: company.currency === 'USD' ? 'USD' : 'INR',
    plan: company.plan === 'Growth' || company.plan === 'Starter' ? company.plan : 'Enterprise',
    createdAt: new Date().toISOString(),
  };

  const cleanAdmin = sanitizeUserRecord(
    safeId,
    { ...adminUser, role: 'admin', pin: adminUser.pin || '1000' },
    `usr_admin_${Date.now().toString(36)}`
  );
  const cleanSales = sanitizeUserRecord(
    safeId,
    { ...salesUser, role: 'salesperson', pin: salesUser.pin || '1001' },
    `usr_sales_${Date.now().toString(36)}`
  );
  const cleanVehicles = starterVehicles
    .slice(0, 10)
    .map((v, i) => sanitizeVehicleRecord(safeId, v, `veh_${Date.now().toString(36)}_${i}`));

  provisionCompanyPartition(cleanCompany, cleanAdmin, cleanSales, cleanVehicles);
  return {
    company: cleanCompany,
    partition: getPublicCompanyPartition(safeId),
  };
}

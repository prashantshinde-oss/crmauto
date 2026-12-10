import path from 'node:path';

export type CurrencyCode = 'INR' | 'USD';

export interface CompanyTenant {
  id: string;
  name: string;
  brand: string;
  city: string;
  address: string;
  phone: string;
  email: string;
  gstin: string;
  dealerCode: string;
  accentColor: string;
  currency: CurrencyCode;
  plan: 'Enterprise' | 'Growth' | 'Starter';
  createdAt: string;
}

export type UserRole = 'admin' | 'salesperson';

export interface CompanyUser {
  id: string;
  companyId: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  designation: string;
  monthlyTarget: number;
  active: boolean;
  pin: string;
}

export type BodyType = 'SUV' | 'Sedan' | 'Hatchback' | 'MPV' | 'EV';
export type FuelType = 'Petrol' | 'Diesel' | 'Electric' | 'Hybrid' | 'CNG';

export interface Vehicle {
  id: string;
  companyId: string;
  brand: string;
  model: string;
  variant: string;
  bodyType: BodyType;
  fuelType: FuelType;
  transmission: string;
  exShowroom: number;
  rtoCharges: number;
  insurance: number;
  accessoriesPack: number;
  extendedWarranty: number;
  colors: string[];
  inStockCount: number;
  imageUrl: string;
  highlights: string[];
}

export type LeadStage =
  | 'New Enquiry'
  | 'Test Drive'
  | 'Quote Sent'
  | 'Negotiation'
  | 'Booked'
  | 'Lost';

export type LeadSource =
  | 'Showroom Walk-in'
  | 'Website'
  | 'Phone Call'
  | 'Referral'
  | 'WhatsApp Campaign';

export interface Lead {
  id: string;
  companyId: string;
  customerName: string;
  phone: string;
  email?: string;
  city?: string;
  budgetMin: number;
  budgetMax: number;
  preferredBodyType?: string;
  preferredFuel?: string;
  interestedVehicleId?: string;
  stage: LeadStage;
  source: LeadSource;
  assignedToUserId: string;
  nextFollowUpAt: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type FollowUpChannel = 'Call' | 'WhatsApp' | 'Showroom Visit' | 'Test Drive';

export type FollowUpOutcome =
  | 'Connected - Interested'
  | 'Test Drive Scheduled'
  | 'Quotation Requested'
  | 'Call Not Answered'
  | 'Showroom Visit Done'
  | 'Budget Discussion';

export interface FollowUpLog {
  id: string;
  companyId: string;
  leadId: string;
  userId: string;
  scheduledAt: string;
  completedAt?: string;
  channel: FollowUpChannel;
  outcome?: FollowUpOutcome;
  notes: string;
  status: 'pending' | 'completed';
}

export interface Quotation {
  id: string;
  quotationNumber: string;
  companyId: string;
  leadId: string;
  customerName: string;
  customerPhone: string;
  customerBudgetMax: number;
  salespersonId: string;
  salespersonName: string;
  salespersonPhone: string;
  vehicleId: string;
  vehicleName: string;
  variant: string;
  selectedColor: string;
  fuelType: string;
  transmission: string;
  exShowroom: number;
  rtoCharges: number;
  insurance: number;
  accessoriesPack: number;
  extendedWarranty: number;
  discount: number;
  exchangeBonus: number;
  onRoadPrice: number;
  downPayment: number;
  loanAmount: number;
  interestRate: number;
  tenureMonths: number;
  monthlyEmi: number;
  validUntil: string;
  notes: string;
  sharedViaWhatsApp: boolean;
  createdAt: string;
}

export interface CompanyDatabasePartition {
  companyId: string;
  users: CompanyUser[];
  vehicles: Vehicle[];
  leads: Lead[];
  followUps: FollowUpLog[];
  quotations: Quotation[];
}

export interface CompanyPartitionSummary {
  companyId: string;
  storagePath: string;
  byteSize: number;
  counts: {
    users: number;
    vehicles: number;
    leads: number;
    followUps: number;
    quotations: number;
  };
}

export const VALID_STAGES: readonly LeadStage[] = [
  'New Enquiry',
  'Test Drive',
  'Quote Sent',
  'Negotiation',
  'Booked',
  'Lost',
];

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export function assertSafeId(value: unknown, label = 'id'): string {
  if (typeof value !== 'string' || !SAFE_ID_REGEX.test(value)) {
    throw new Error(`Invalid ${label} format`);
  }
  return value;
}

export function resolveSafeSubpath(baseDir: string, ...segments: string[]): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, ...segments);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Path traversal attempt blocked');
  }
  return resolvedTarget;
}

export function sanitizeString(value: unknown, maxLen = 240, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.trim().slice(0, maxLen);
}

export function sanitizePositiveNumber(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return n;
}

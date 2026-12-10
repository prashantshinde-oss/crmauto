import fs from 'node:fs';
import path from 'node:path';
import {
  assertSafeId,
  resolveSafeSubpath,
  type CompanyDatabasePartition,
  type CompanyPartitionSummary,
  type CompanyTenant,
  type CompanyUser,
  type FollowUpLog,
  type Lead,
  type Quotation,
  type Vehicle,
} from './schema.ts';
import { SEED_COMPANIES, SEED_PARTITIONS } from './seed.ts';

const DB_ROOT = path.resolve(process.cwd(), 'database');
const TENANTS_FILE = path.join(DB_ROOT, 'tenants.json');
const COMPANIES_DIR = path.join(DB_ROOT, 'companies');

type PartitionCollection = 'users' | 'vehicles' | 'leads' | 'followups' | 'quotations';

const COLLECTION_FILES: Record<PartitionCollection, string> = {
  users: 'users.json',
  vehicles: 'vehicles.json',
  leads: 'leads.json',
  followups: 'followups.json',
  quotations: 'quotations.json',
};

function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  ensureDir(path.dirname(filePath));
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function readJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getCompanyDir(companyId: string): string {
  const safeId = assertSafeId(companyId, 'companyId');
  return resolveSafeSubpath(COMPANIES_DIR, safeId);
}

function getCollectionFile(companyId: string, collection: PartitionCollection): string {
  const companyDir = getCompanyDir(companyId);
  return resolveSafeSubpath(companyDir, COLLECTION_FILES[collection]);
}

export function initDatabase(): void {
  ensureDir(DB_ROOT);
  ensureDir(COMPANIES_DIR);

  if (!fs.existsSync(TENANTS_FILE)) {
    writeJsonAtomic(TENANTS_FILE, SEED_COMPANIES);
  }

  const companies = readJson<CompanyTenant[]>(TENANTS_FILE, SEED_COMPANIES);
  for (const company of companies) {
    const companyDir = getCompanyDir(company.id);
    if (!fs.existsSync(companyDir)) {
      const seed = SEED_PARTITIONS[company.id] ?? {
        companyId: company.id,
        users: [],
        vehicles: [],
        leads: [],
        followUps: [],
        quotations: [],
      };
      writePartition(company.id, seed);
    }
  }
}

export function listCompanies(): CompanyTenant[] {
  initDatabase();
  return readJson<CompanyTenant[]>(TENANTS_FILE, SEED_COMPANIES);
}

export function getCompanyPartition(companyId: string): CompanyDatabasePartition {
  initDatabase();
  const safeId = assertSafeId(companyId, 'companyId');
  const companies = listCompanies();
  if (!companies.some((c) => c.id === safeId)) {
    throw new Error(`Company '${safeId}' not found`);
  }

  return {
    companyId: safeId,
    users: readJson<CompanyUser[]>(getCollectionFile(safeId, 'users'), []),
    vehicles: readJson<Vehicle[]>(getCollectionFile(safeId, 'vehicles'), []),
    leads: readJson<Lead[]>(getCollectionFile(safeId, 'leads'), []),
    followUps: readJson<FollowUpLog[]>(getCollectionFile(safeId, 'followups'), []),
    quotations: readJson<Quotation[]>(getCollectionFile(safeId, 'quotations'), []),
  };
}

export function writePartition(companyId: string, partition: CompanyDatabasePartition): void {
  const safeId = assertSafeId(companyId, 'companyId');
  writeJsonAtomic(getCollectionFile(safeId, 'users'), partition.users);
  writeJsonAtomic(getCollectionFile(safeId, 'vehicles'), partition.vehicles);
  writeJsonAtomic(getCollectionFile(safeId, 'leads'), partition.leads);
  writeJsonAtomic(getCollectionFile(safeId, 'followups'), partition.followUps);
  writeJsonAtomic(getCollectionFile(safeId, 'quotations'), partition.quotations);
}

export function writeCollection<T>(
  companyId: string,
  collection: PartitionCollection,
  records: T[]
): void {
  const safeId = assertSafeId(companyId, 'companyId');
  writeJsonAtomic(getCollectionFile(safeId, collection), records);
}

export function readCollection<T>(companyId: string, collection: PartitionCollection): T[] {
  const safeId = assertSafeId(companyId, 'companyId');
  return readJson<T[]>(getCollectionFile(safeId, collection), []);
}

export function provisionCompanyPartition(
  company: CompanyTenant,
  adminUser: CompanyUser,
  salesUser: CompanyUser,
  starterVehicles: Vehicle[]
): CompanyTenant {
  initDatabase();
  const safeId = assertSafeId(company.id, 'companyId');
  const companies = listCompanies();
  if (companies.some((c) => c.id === safeId)) {
    throw new Error(`Company '${safeId}' already exists`);
  }

  writeJsonAtomic(TENANTS_FILE, [...companies, company]);
  writePartition(safeId, {
    companyId: safeId,
    users: [adminUser, salesUser],
    vehicles: starterVehicles,
    leads: [],
    followUps: [],
    quotations: [],
  });
  return company;
}

export function resetCompanyPartition(companyId: string): CompanyDatabasePartition {
  const safeId = assertSafeId(companyId, 'companyId');
  const seed = SEED_PARTITIONS[safeId];
  if (seed) {
    writePartition(safeId, seed);
    return seed;
  }
  const current = getCompanyPartition(safeId);
  const cleaned: CompanyDatabasePartition = {
    companyId: safeId,
    users: current.users,
    vehicles: current.vehicles,
    leads: [],
    followUps: [],
    quotations: [],
  };
  writePartition(safeId, cleaned);
  return cleaned;
}

export function getCompanyPartitionSummary(companyId: string): CompanyPartitionSummary {
  const safeId = assertSafeId(companyId, 'companyId');
  const partition = getCompanyPartition(safeId);
  let byteSize = 0;

  for (const col of Object.keys(COLLECTION_FILES) as PartitionCollection[]) {
    const file = getCollectionFile(safeId, col);
    if (fs.existsSync(file)) {
      byteSize += fs.statSync(file).size;
    }
  }

  return {
    companyId: safeId,
    storagePath: `database/companies/${safeId}/`,
    byteSize,
    counts: {
      users: partition.users.length,
      vehicles: partition.vehicles.length,
      leads: partition.leads.length,
      followUps: partition.followUps.length,
      quotations: partition.quotations.length,
    },
  };
}

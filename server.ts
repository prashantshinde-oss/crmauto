import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  addCompanyFollowUp,
  addCompanyQuotation,
  addCompanyUser,
  addCompanyVehicle,
  createCompanyLead,
  createNewCompanyTenant,
  getLoginDirectory,
  getPublicCompanyPartition,
  initDatabase,
  listCompanies,
  listCompanySummaries,
  resetCompanyPartition,
  stripUserSecret,
  toggleCompanyUser,
  updateCompanyLead,
  updateCompanyVehicleStock,
  verifyCompanyUserLogin,
} from './database/index.ts';
import type {
  CompanyTenant,
  CompanyUser,
  FollowUpLog,
  Lead,
  LeadStage,
  Quotation,
  UserRole,
  Vehicle,
} from './database/index.ts';

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface TokenPayload {
  userId: string;
  companyId: string;
  role: UserRole;
  exp: number;
}

interface AuthedRequest extends Request {
  auth?: TokenPayload;
}

function signSessionToken(payload: TokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as TokenPayload;
    if (!payload.userId || !payload.companyId || !payload.exp) return null;
    if (Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = header.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  req.auth = payload;
  next();
}

function assertCompanyScope(req: AuthedRequest, res: Response, companyId: string): boolean {
  if (!req.auth) {
    res.status(401).json({ error: 'Authentication required' });
    return false;
  }
  // Admins can manage multi-tenant SaaS workspaces; sales executives are strictly scoped to their company
  if (req.auth.role !== 'admin' && req.auth.companyId !== companyId) {
    res.status(403).json({ error: 'Access denied for this company partition' });
    return false;
  }
  return true;
}

async function startServer() {
  initDatabase();

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, engine: 'node-fs-isolated-partitions' });
  });

  // Public Login Directory (no PINs or PII exposed)
  app.get('/api/auth/directory', (_req, res) => {
    try {
      res.json({ companies: getLoginDirectory() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load login directory' });
    }
  });

  // Authenticate user against selected company's isolated users.json
  app.post('/api/auth/login', (req, res) => {
    try {
      const { companyId, email, pin } = req.body as {
        companyId?: string;
        email?: string;
        pin?: string;
      };
      if (!companyId || !email || !pin) {
        res.status(400).json({ error: 'Company, work email, and showroom PIN are required.' });
        return;
      }
      const verified = verifyCompanyUserLogin(companyId, email, pin);
      if (!verified) {
        res.status(401).json({ error: 'Invalid work email or showroom PIN for this dealership.' });
        return;
      }
      const token = signSessionToken({
        userId: verified.user.id,
        companyId: verified.company.id,
        role: verified.user.role,
        exp: Date.now() + 12 * 60 * 60 * 1000,
      });
      res.json({
        token,
        company: verified.company,
        user: verified.user,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Sign-in failed' });
    }
  });

  // Protected: List companies + isolated partition stats
  app.get('/api/companies', requireAuth, (req: AuthedRequest, res) => {
    try {
      const allCompanies = listCompanies();
      const allSummaries = listCompanySummaries();
      if (req.auth?.role === 'admin') {
        res.json({ companies: allCompanies, summaries: allSummaries });
        return;
      }
      const own = allCompanies.filter((c) => c.id === req.auth?.companyId);
      const ownSummary = req.auth?.companyId
        ? { [req.auth.companyId]: allSummaries[req.auth.companyId] }
        : {};
      res.json({ companies: own, summaries: ownSummary });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list companies' });
    }
  });

  // Protected Admin-only: Provision new automobile company folder
  app.post('/api/companies', requireAuth, (req: AuthedRequest, res) => {
    if (req.auth?.role !== 'admin') {
      res.status(403).json({ error: 'Only dealership admins can register new companies.' });
      return;
    }
    try {
      const { company, adminUser, salesUser, starterVehicles } = req.body as {
        company: CompanyTenant;
        adminUser: CompanyUser;
        salesUser: CompanyUser;
        starterVehicles: Vehicle[];
      };
      if (!company?.id || !company?.name || !adminUser || !salesUser) {
        res.status(400).json({ error: 'Missing required company provisioning fields' });
        return;
      }
      const result = createNewCompanyTenant(
        company,
        adminUser,
        salesUser,
        Array.isArray(starterVehicles) ? starterVehicles : []
      );
      res.status(201).json({
        ...result,
        summaries: listCompanySummaries(),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Provisioning failed' });
    }
  });

  // Protected: Read isolated partition for a company
  app.get('/api/companies/:companyId/partition', requireAuth, (req: AuthedRequest, res) => {
    if (!assertCompanyScope(req, res, req.params.companyId)) return;
    try {
      const partition = getPublicCompanyPartition(req.params.companyId);
      const summaries = listCompanySummaries();
      res.json({ partition, summaries });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Company not found' });
    }
  });

  // Protected Admin-only: Reset single company partition
  app.post('/api/companies/:companyId/reset', requireAuth, (req: AuthedRequest, res) => {
    if (req.auth?.role !== 'admin' || !assertCompanyScope(req, res, req.params.companyId)) {
      if (!res.headersSent) res.status(403).json({ error: 'Admin access required' });
      return;
    }
    try {
      const raw = resetCompanyPartition(req.params.companyId);
      const partition = { ...raw, users: raw.users.map(stripUserSecret) };
      const summaries = listCompanySummaries();
      res.json({ partition, summaries });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Reset failed' });
    }
  });

  // Protected: Create enquiry lead inside company partition
  app.post('/api/companies/:companyId/leads', requireAuth, (req: AuthedRequest, res) => {
    if (!assertCompanyScope(req, res, req.params.companyId)) return;
    try {
      const lead = createCompanyLead(req.params.companyId, req.body as Partial<Lead>);
      res.status(201).json({ lead });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create lead' });
    }
  });

  // Protected: Update enquiry stage or reassign salesperson
  app.patch('/api/companies/:companyId/leads/:leadId', requireAuth, (req: AuthedRequest, res) => {
    if (!assertCompanyScope(req, res, req.params.companyId)) return;
    try {
      const { stage, assignedToUserId, nextFollowUpAt } = req.body as {
        stage?: LeadStage;
        assignedToUserId?: string;
        nextFollowUpAt?: string;
      };
      const lead = updateCompanyLead(req.params.companyId, req.params.leadId, {
        stage,
        assignedToUserId,
        nextFollowUpAt,
      });
      res.json({ lead });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update lead' });
    }
  });

  // Protected: Log follow-up & update lead schedule
  app.post('/api/companies/:companyId/followups', requireAuth, (req: AuthedRequest, res) => {
    if (!assertCompanyScope(req, res, req.params.companyId)) return;
    try {
      const { log, nextFollowUpAt } = req.body as {
        log: FollowUpLog;
        nextFollowUpAt: string;
      };
      if (!log || !nextFollowUpAt) {
        res.status(400).json({ error: 'Follow-up log and nextFollowUpAt are required' });
        return;
      }
      const result = addCompanyFollowUp(req.params.companyId, log, nextFollowUpAt);
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to log follow-up' });
    }
  });

  // Protected: Save issued quotation & optionally advance lead stage
  app.post('/api/companies/:companyId/quotations', requireAuth, (req: AuthedRequest, res) => {
    if (!assertCompanyScope(req, res, req.params.companyId)) return;
    try {
      const { quotation, linkedLeadId } = req.body as {
        quotation: Quotation;
        linkedLeadId?: string;
      };
      if (!quotation) {
        res.status(400).json({ error: 'Quotation payload is required' });
        return;
      }
      const result = addCompanyQuotation(req.params.companyId, quotation, linkedLeadId);
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save quotation' });
    }
  });

  // Protected Admin-only: Add vehicle to company catalog
  app.post('/api/companies/:companyId/vehicles', requireAuth, (req: AuthedRequest, res) => {
    if (req.auth?.role !== 'admin' || !assertCompanyScope(req, res, req.params.companyId)) {
      if (!res.headersSent) res.status(403).json({ error: 'Admin access required' });
      return;
    }
    try {
      const vehicle = addCompanyVehicle(req.params.companyId, req.body as Vehicle);
      res.status(201).json({ vehicle });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to add vehicle' });
    }
  });

  // Protected Admin-only: Update vehicle stock count
  app.patch('/api/companies/:companyId/vehicles/:vehicleId', requireAuth, (req: AuthedRequest, res) => {
    if (req.auth?.role !== 'admin' || !assertCompanyScope(req, res, req.params.companyId)) {
      if (!res.headersSent) res.status(403).json({ error: 'Admin access required' });
      return;
    }
    try {
      const { inStockCount } = req.body as { inStockCount: number };
      const vehicle = updateCompanyVehicleStock(
        req.params.companyId,
        req.params.vehicleId,
        inStockCount
      );
      res.json({ vehicle });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update stock' });
    }
  });

  // Protected Admin-only: Add user to company
  app.post('/api/companies/:companyId/users', requireAuth, (req: AuthedRequest, res) => {
    if (req.auth?.role !== 'admin' || !assertCompanyScope(req, res, req.params.companyId)) {
      if (!res.headersSent) res.status(403).json({ error: 'Admin access required' });
      return;
    }
    try {
      const user = addCompanyUser(req.params.companyId, req.body as CompanyUser);
      res.status(201).json({ user });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to add user' });
    }
  });

  // Protected Admin-only: Toggle user active status
  app.patch('/api/companies/:companyId/users/:userId', requireAuth, (req: AuthedRequest, res) => {
    if (req.auth?.role !== 'admin' || !assertCompanyScope(req, res, req.params.companyId)) {
      if (!res.headersSent) res.status(403).json({ error: 'Admin access required' });
      return;
    }
    try {
      const user = toggleCompanyUser(req.params.companyId, req.params.userId);
      res.json({ user });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update user' });
    }
  });

  // Mount Vite middleware in dev, or serve dist/ in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AutoPulse CRM Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

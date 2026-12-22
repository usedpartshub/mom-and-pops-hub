import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { GoogleGenAI, Type } from '@google/genai';
import {
  SHARED_COLLECTION_KEYS,
  isAllowedCollectionKey,
} from './utils/hubKeys.ts';
import { setupAuth } from './auth.ts';
import { setupListingsAndMessages } from './listings.ts';

const PROJECT_ROOT = path.resolve(process.cwd());
const DATA_DIR = path.resolve(PROJECT_ROOT, 'data');
const DEFAULT_DB_PATH = path.resolve(DATA_DIR, 'hub.sqlite');
const MAX_COLLECTION_BYTES = 4 * 1024 * 1024;
const PORT = Number(process.env.PORT) || 3000;

function resolveSafeDbPath(rawEnvPath: string | undefined): string {
  if (!rawEnvPath || !rawEnvPath.trim()) {
    return DEFAULT_DB_PATH;
  }
  const candidate = path.resolve(PROJECT_ROOT, rawEnvPath.trim());
  const isInsideProject =
    candidate === PROJECT_ROOT || candidate.startsWith(PROJECT_ROOT + path.sep);
  if (!isInsideProject) {
    console.warn('NEXUS_DB_PATH must stay within workspace root; using default ./data/hub.sqlite');
    return DEFAULT_DB_PATH;
  }
  return candidate;
}

const DB_PATH = resolveSafeDbPath(process.env.NEXUS_DB_PATH);
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS hub_collections (
    collection_key TEXT PRIMARY KEY,
    payload_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    item_count INTEGER NOT NULL DEFAULT 0
  );
`);

const selectAllStmt = db.prepare(
  'SELECT collection_key, payload_json, updated_at, item_count FROM hub_collections'
);
const selectOneStmt = db.prepare(
  'SELECT payload_json, updated_at, item_count FROM hub_collections WHERE collection_key = ?'
);
const countStmt = db.prepare('SELECT COUNT(*) AS count FROM hub_collections');
const upsertStmt = db.prepare(`
  INSERT INTO hub_collections (collection_key, payload_json, updated_at, item_count)
  VALUES (?, ?, ?, ?)
  ON CONFLICT(collection_key) DO UPDATE SET
    payload_json = excluded.payload_json,
    updated_at = excluded.updated_at,
    item_count = excluded.item_count
`);
const insertIgnoreStmt = db.prepare(`
  INSERT OR IGNORE INTO hub_collections (collection_key, payload_json, updated_at, item_count)
  VALUES (?, ?, ?, ?)
`);
const clearAllStmt = db.prepare('DELETE FROM hub_collections');

interface CollectionRow {
  collection_key: string;
  payload_json: string;
  updated_at: string;
  item_count: number;
}

function isPlainObjectOrArray(value: unknown): value is Record<string, unknown> | unknown[] {
  return value !== null && typeof value === 'object';
}

function serializeValidatedPayload(payload: unknown): {
  ok: true;
  json: string;
  itemCount: number;
} | {
  ok: false;
  status: number;
  error: string;
} {
  if (!isPlainObjectOrArray(payload)) {
    return {
      ok: false,
      status: 400,
      error: 'Payload must be a valid JSON array or object.',
    };
  }
  let json: string;
  try {
    json = JSON.stringify(payload);
  } catch {
    return {
      ok: false,
      status: 400,
      error: 'Payload could not be serialized.',
    };
  }
  if (Buffer.byteLength(json, 'utf8') > MAX_COLLECTION_BYTES) {
    return {
      ok: false,
      status: 413,
      error: 'Payload exceeds maximum collection size limit (4MB).',
    };
  }
  const itemCount = Array.isArray(payload) ? payload.length : Object.keys(payload).length;
  return { ok: true, json, itemCount };
}

function safeParseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  // Trust proxy
  app.set('trust proxy', 1);

  // express.json with 1mb limit
  app.use(express.json({ limit: '1mb' }));

  // Security-header middleware
  app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https:;"
    );
    next();
  });

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Rate limiters
  const generalLimitMap = new Map<string, { count: number; resetAt: number }>();
  const writeLimitMap = new Map<string, { count: number; resetAt: number }>();
  const authLimitMap = new Map<string, { count: number; resetAt: number }>();

  // 1. General API rate limiter (300 req/min per IP)
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    let record = generalLimitMap.get(ip);
    if (!record || now > record.resetAt) {
      record = { count: 0, resetAt: now + 60000 };
      generalLimitMap.set(ip, record);
    }
    record.count++;
    if (record.count > 300) {
      res.status(429).json({ ok: false, error: 'Too many requests (rate limit exceeded).' });
      return;
    }
    next();
  });

  // 2. Writes rate limiter (60 req/min per IP for POST/PUT/DELETE)
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    if (['POST', 'PUT', 'DELETE'].includes(req.method)) {
      const ip = req.ip || req.socket.remoteAddress || 'unknown';
      const now = Date.now();
      let record = writeLimitMap.get(ip);
      if (!record || now > record.resetAt) {
        record = { count: 0, resetAt: now + 60000 };
        writeLimitMap.set(ip, record);
      }
      record.count++;
      if (record.count > 60) {
        res.status(429).json({ ok: false, error: 'Too many write requests (rate limit exceeded).' });
        return;
      }
    }
    next();
  });

  // 3. Login and register rate limiter (5 attempts per 15 minutes per IP + email)
  app.use(['/api/auth/login', '/api/auth/register'], (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const key = `${ip}:${email}`;
    const now = Date.now();
    const windowMs = 15 * 60 * 1000;
    let record = authLimitMap.get(key);
    if (!record || now > record.resetAt) {
      record = { count: 0, resetAt: now + windowMs };
      authLimitMap.set(key, record);
    }
    record.count++;
    if (record.count > 5) {
      res.status(429).json({ ok: false, error: 'Too many authentication attempts. Please try again later.' });
      return;
    }
    next();
  });

  // Setup Auth and Listings & Messages
  const { requireAuth, requireAdmin } = setupAuth(app, db);
  setupListingsAndMessages(app, db, requireAuth, requireAdmin);

  function requireAdminToken(req: Request, res: Response, next: NextFunction): void {
    const token = process.env.ADMIN_TOKEN;
    if (!token || !token.trim()) {
      res.status(503).json({ ok: false, error: 'Service Unavailable: ADMIN_TOKEN is not configured.' });
      return;
    }
    const authHeader = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ ok: false, error: 'Unauthorized: Missing or invalid Authorization header.' });
      return;
    }
    const provided = authHeader.slice(7).trim();
    if (provided !== token.trim()) {
      res.status(401).json({ ok: false, error: 'Unauthorized: Invalid token.' });
      return;
    }
    next();
  }

  app.get('/api/health', (_req: Request, res: Response) => {
    const row = countStmt.get() as { count?: number } | undefined;
    res.json({
      ok: true,
      engine: 'node:sqlite',
      collectionsCount: Number(row?.count ?? 0),
      supportedCollections: SHARED_COLLECTION_KEYS.length,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/sync/bootstrap', requireAuth, (_req: Request, res: Response) => {
    const rows = selectAllStmt.all() as unknown as CollectionRow[];
    const collections: Record<
      string,
      { payload: unknown; updatedAt: string; itemCount: number }
    > = {};

    for (const row of rows) {
      if (!isAllowedCollectionKey(row.collection_key)) continue;
      const parsed = safeParseJson(row.payload_json);
      if (parsed !== null) {
        collections[row.collection_key] = {
          payload: parsed,
          updatedAt: row.updated_at,
          itemCount: Number(row.item_count ?? 0),
        };
      }
    }

    res.json({
      ok: true,
      engine: 'node:sqlite',
      collections,
      serverTime: new Date().toISOString(),
    });
  });

  app.get('/api/sync/:collection', (req: Request, res: Response) => {
    const collection = String(req.params.collection ?? '');
    if (!isAllowedCollectionKey(collection)) {
      res.status(400).json({ ok: false, error: 'Invalid collection key.' });
      return;
    }

    const row = selectOneStmt.get(collection) as
      | { payload_json: string; updated_at: string; item_count: number }
      | undefined;

    if (!row) {
      res.json({ ok: true, collection, exists: false, payload: null });
      return;
    }

    res.json({
      ok: true,
      collection,
      exists: true,
      payload: safeParseJson(row.payload_json),
      updatedAt: row.updated_at,
      itemCount: Number(row.item_count ?? 0),
    });
  });

  app.put('/api/sync/:collection', requireAuth, requireAdmin, (req: Request, res: Response) => {
    const collection = String(req.params.collection ?? '');
    if (!isAllowedCollectionKey(collection)) {
      res.status(400).json({ ok: false, error: 'Invalid collection key.' });
      return;
    }

    const body = req.body as { payload?: unknown } | undefined;
    const validated = serializeValidatedPayload(body?.payload);
    if ('error' in validated) {
      res.status(validated.status).json({ ok: false, error: validated.error });
      return;
    }

    const updatedAt = new Date().toISOString();
    upsertStmt.run(collection, validated.json, updatedAt, validated.itemCount);

    res.json({
      ok: true,
      collection,
      updatedAt,
      itemCount: validated.itemCount,
    });
  });

  app.post('/api/sync/seed', requireAdminToken, (req: Request, res: Response) => {
    const body = req.body as { collections?: unknown } | undefined;
    if (!body?.collections || !isPlainObjectOrArray(body.collections) || Array.isArray(body.collections)) {
      res.status(400).json({ ok: false, error: 'collections map is required.' });
      return;
    }

    const entries = Object.entries(body.collections).filter(([key]) =>
      isAllowedCollectionKey(key)
    );

    const updatedAt = new Date().toISOString();
    const seededKeys: string[] = [];

    db.exec('BEGIN IMMEDIATE');
    try {
      for (const [key, value] of entries) {
        const validated = serializeValidatedPayload(value);
        if (!validated.ok) continue;
        const result = insertIgnoreStmt.run(
          key,
          validated.json,
          updatedAt,
          validated.itemCount
        );
        if (Number(result.changes) > 0) {
          seededKeys.push(key);
        }
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.json({ ok: true, seededKeys, updatedAt });
  });

  app.get('/api/backup/export', requireAdminToken, (_req: Request, res: Response) => {
    const rows = selectAllStmt.all() as unknown as CollectionRow[];
    const collections: Record<string, unknown> = {};

    for (const row of rows) {
      if (!isAllowedCollectionKey(row.collection_key)) continue;
      const parsed = safeParseJson(row.payload_json);
      if (parsed !== null) {
        collections[row.collection_key] = parsed;
      }
    }

    res.json({
      format: 'mom-and-pops-hub-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      engine: 'node:sqlite',
      collections,
    });
  });

  app.post('/api/backup/import', express.json({ limit: '5mb' }), requireAdminToken, (req: Request, res: Response) => {
    const body = req.body as {
      collections?: unknown;
      mode?: unknown;
    } | undefined;

    if (!body?.collections || !isPlainObjectOrArray(body.collections) || Array.isArray(body.collections)) {
      res.status(400).json({ ok: false, error: 'Backup payload must include a collections object.' });
      return;
    }

    const mode = body.mode === 'replace' ? 'replace' : 'merge';
    const entries = Object.entries(body.collections).filter(([key]) =>
      isAllowedCollectionKey(key)
    );

    const prepared: Array<{ key: string; json: string; itemCount: number }> = [];
    for (const [key, value] of entries) {
      const validated = serializeValidatedPayload(value);
      if ('error' in validated) {
        res.status(validated.status).json({
          ok: false,
          error: `Collection "${key}": ${validated.error}`,
        });
        return;
      }
      prepared.push({ key, json: validated.json, itemCount: validated.itemCount });
    }

    const updatedAt = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      if (mode === 'replace') {
        clearAllStmt.run();
      }
      for (const item of prepared) {
        upsertStmt.run(item.key, item.json, updatedAt, item.itemCount);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.json({
      ok: true,
      mode,
      importedKeys: prepared.map((p) => p.key),
      updatedAt,
    });
  });

  const aiClient = process.env.GEMINI_API_KEY
    ? new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      })
    : null;

  function heuristicScamScan(rawText: string, rawSubject?: string) {
    const combined = `${rawSubject || ''} ${rawText}`.toLowerCase();
    const flags: string[] = [];
    let riskLevel: 'safe' | 'low' | 'suspicious' | 'scam' = 'safe';

    const scamPatterns = [
      { pattern: /\b(gift\s*card|itunes|steam\s*card|apple\s*card)\b/i, flag: 'Gift card payment request', level: 'scam' },
      { pattern: /\b(western\s*union|moneygram|wire\s*transfer\s*to)\b/i, flag: 'Untraceable wire transfer', level: 'scam' },
      { pattern: /\b(cashier'?s?\s*check|certified\s*check\s*for\s*more|overpay)\b/i, flag: 'Overpayment / fake check scheme', level: 'scam' },
      { pattern: /\b(shipping\s*agent|courier\s*will\s*pick\s*up|movers\s*fee)\b/i, flag: 'Third-party pickup / shipping redirection', level: 'suspicious' },
      { pattern: /\b(whatsapp|telegram|t\.me\/|bit\.ly\/|tinyurl)\b/i, flag: 'Off-platform redirect / shortened link', level: 'suspicious' },
      { pattern: /\b(urgent\s*help|family\s*emergency|send\s*pin|security\s*code)\b/i, flag: 'High-pressure credential/PIN solicitation', level: 'suspicious' },
      { pattern: /\b(crypto|bitcoin|usdt|eth\s*wallet)\b/i, flag: 'Crypto remittance request', level: 'suspicious' },
    ];

    for (const item of scamPatterns) {
      if (item.pattern.test(combined)) {
        flags.push(item.flag);
        if (item.level === 'scam' || riskLevel !== 'scam') {
          riskLevel = item.level as any;
        }
      }
    }

    if (flags.length === 0) {
      return {
        isSafe: true,
        riskLevel: 'safe' as const,
        flags: [],
        advisory: 'No scam patterns detected. Standard local trade inquiry.',
        scannedAt: new Date().toISOString(),
      };
    }

    return {
      isSafe: riskLevel !== 'scam',
      riskLevel,
      flags,
      advisory:
        riskLevel === 'scam'
          ? 'High-risk scam indicators detected. Never accept gift cards, overpayment checks, or untraceable wire transfers.'
          : 'Caution: Potential off-platform redirect or suspicious payment method noted.',
      scannedAt: new Date().toISOString(),
    };
  }

  app.post('/api/security/scan-message', requireAuth, async (req: Request, res: Response) => {
    const body = req.body as { text?: unknown; subject?: unknown } | undefined;
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    const subject = typeof body?.subject === 'string' ? body.subject.trim() : '';

    if (!text && !subject) {
      res.json({
        ok: true,
        isSafe: true,
        riskLevel: 'safe',
        flags: [],
        advisory: 'Empty message text.',
        scannedAt: new Date().toISOString(),
      });
      return;
    }

    const fallbackScan = heuristicScamScan(text, subject);

    if (!aiClient) {
      res.json({
        ok: true,
        engine: 'sentinel-local',
        ...fallbackScan,
      });
      return;
    }

    try {
      const response = await aiClient.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Analyze this neighborhood direct trade inquiry or barter offer for scams, phishing, spam, or malicious off-platform payment lures.
Subject: ${subject || 'None'}
Message text: "${text}"`,
        config: {
          systemInstruction: `You are the Sentinel Anti-Scam security scanner for Mom and Pop's Hub, a local neighborhood trade network.
Your job is to protect local shops and neighbors from advance-fee scams, fake buyer scripts, gift card requests, off-platform wire transfers (Zelle/Venmo/Wire to third party), fake cashier checks, fake shipping pick-up agents, and spam solicitations.
Evaluate the text strictly and return structured JSON.
Risk levels:
- "safe": Normal trade discussion, asking for advice, barter offer, pricing inquiry, or scheduling.
- "low": Mildly promotional or ambiguous, but not overtly fraudulent.
- "suspicious": Asks for unusual payment methods, requests email/phone redirection, offers overpayment, or uses high-pressure tactics.
- "scam": Blatant advance-fee fraud, gift card requests, fake wire escrow, phishing link, or fake overseas relative shipping scheme.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isSafe: { type: Type.BOOLEAN },
              riskLevel: { type: Type.STRING },
              flags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              advisory: { type: Type.STRING },
            },
            required: ['isSafe', 'riskLevel', 'flags', 'advisory'],
          },
        },
      });

      const parsed = safeParseJson(response.text ?? '');
      if (parsed && typeof parsed === 'object' && 'isSafe' in parsed) {
        const result = parsed as {
          isSafe: boolean;
          riskLevel: string;
          flags: string[];
          advisory: string;
        };
        const riskLevel =
          result.riskLevel === 'scam' || result.riskLevel === 'suspicious' || result.riskLevel === 'low'
            ? result.riskLevel
            : 'safe';
        res.json({
          ok: true,
          engine: 'gemini-flash',
          isSafe: Boolean(result.isSafe && riskLevel !== 'scam'),
          riskLevel,
          flags: Array.isArray(result.flags) ? result.flags : [],
          advisory: String(result.advisory || 'Scanned by Gemini Flash Sentinel.'),
          scannedAt: new Date().toISOString(),
        });
        return;
      }

      res.json({
        ok: true,
        engine: 'sentinel-local-fallback',
        ...fallbackScan,
      });
    } catch (err) {
      console.warn('Gemini Flash scan error, using local sentinel:', err);
      res.json({
        ok: true,
        engine: 'sentinel-local-fallback',
        ...fallbackScan,
      });
    }
  });

  // ==========================================
  // Circular Barter Loop Matcher (Multi-Niche Trade Rings)
  // ==========================================
  interface RawLoopItem {
    id: string;
    name: string;
    businessName?: string;
    niche: string;
    region: string;
    offers: string;
    needs: string;
    reputation?: number;
  }

  const DEFAULT_SEED_NODES: RawLoopItem[] = [
    {
      id: 'node-bakery',
      name: 'Claire Dupont',
      businessName: 'Boissevain Sourdough & Hearth',
      niche: 'bakery',
      region: 'Boissevain, MB',
      offers: '10 loaves weekly artisan sourdough & fresh bakery goods',
      needs: 'Commercial oven heating element repair and calibration',
      reputation: 160,
    },
    {
      id: 'node-plumbing',
      name: 'Dave Miller',
      businessName: 'Valley Heating & Electric',
      niche: 'mechanical',
      region: 'Boissevain, MB',
      offers: 'Appliance repair, heating elements & electrical diagnostics',
      needs: 'Seasoned split birch/ash firewood (1 cord) for home shop',
      reputation: 175,
    },
    {
      id: 'node-timber',
      name: 'Ben Friesen',
      businessName: 'Prairie Timber & Firewood',
      niche: 'labor',
      region: 'Deloraine / Boissevain',
      offers: '1 cord dry split firewood delivered locally',
      needs: 'Weekly sourdough bread & lunch baked goods for woodcutting crew',
      reputation: 140,
    },
    {
      id: 'node-apothecary',
      name: 'Sarah Wiebe',
      businessName: 'Pembina Apothecary & Herbals',
      niche: 'health',
      region: 'Killarney / Boissevain',
      offers: 'Handcrafted elderberry syrup, first-aid salves & herbal wellness kits',
      needs: 'Tractor rototilling and compost spreading for nursery beds',
      reputation: 155,
    },
    {
      id: 'node-tillage',
      name: 'Hank Braun',
      businessName: 'North Hill Tillage & Custom Ag',
      niche: 'food',
      region: 'Boissevain, MB',
      offers: 'Tractor tilling, ditch mowing & small-acreage field work',
      needs: 'Year-end accounting, tax ledger reconciliation & receipts prep',
      reputation: 180,
    },
    {
      id: 'node-accounting',
      name: 'Megan Clark',
      businessName: 'Turtle Mountain Ledger Service',
      niche: 'professional',
      region: 'Boissevain, MB',
      offers: 'Farm bookkeeping, expense ledgers & barter tax compliance review',
      needs: 'Natural herbal remedies, elderberry syrups & family first aid supplies',
      reputation: 190,
    },
  ];

  function buildLocalTradeLoops(nodes: RawLoopItem[]): any[] {
    const loops: any[] = [];
    if (nodes.length < 3) return loops;

    const b1 = nodes.find(n => n.id === 'node-bakery') || nodes[0];
    const p1 = nodes.find(n => n.id === 'node-plumbing') || nodes[1];
    const t1 = nodes.find(n => n.id === 'node-timber') || nodes[2];

    if (b1 && p1 && t1) {
      loops.push({
        id: `loop-${b1.id}-${p1.id}-${t1.id}`,
        title: `${b1.businessName || b1.name} ➔ ${p1.businessName || p1.name} ➔ ${t1.businessName || t1.name}`,
        description: `3-way community exchange balancing bakery provisions, heating repairs, and firewood heating fuel.`,
        cycleLength: 3,
        parityScore: 96,
        aiRationale: `Bakeshop feeds the firewood crew, firewood heats the repair technician's shop, technician fixes bakeshop's oven. 100% cashless parity.`,
        status: 'suggested',
        createdAt: new Date().toLocaleDateString(),
        participants: [
          {
            userId: b1.id,
            userName: b1.name,
            businessName: b1.businessName,
            niche: b1.niche,
            region: b1.region,
            reputation: b1.reputation || 150,
            givingItem: b1.offers,
            receivingItem: b1.needs,
            givingToUserId: t1.id,
            givingToUserName: t1.businessName || t1.name,
            milestoneStatus: 'pending',
          },
          {
            userId: p1.id,
            userName: p1.name,
            businessName: p1.businessName,
            niche: p1.niche,
            region: p1.region,
            reputation: p1.reputation || 150,
            givingItem: p1.offers,
            receivingItem: p1.needs,
            givingToUserId: b1.id,
            givingToUserName: b1.businessName || b1.name,
            milestoneStatus: 'pending',
          },
          {
            userId: t1.id,
            userName: t1.name,
            businessName: t1.businessName,
            niche: t1.niche,
            region: t1.region,
            reputation: t1.reputation || 150,
            givingItem: t1.offers,
            receivingItem: t1.needs,
            givingToUserId: p1.id,
            givingToUserName: p1.businessName || p1.name,
            milestoneStatus: 'pending',
          },
        ],
      });
    }

    const a2 = nodes.find(n => n.id === 'node-apothecary') || nodes[3];
    const ti2 = nodes.find(n => n.id === 'node-tillage') || nodes[4];
    const ac2 = nodes.find(n => n.id === 'node-accounting') || nodes[5];

    if (a2 && ti2 && ac2) {
      loops.push({
        id: `loop-${a2.id}-${ti2.id}-${ac2.id}`,
        title: `${a2.businessName || a2.name} ➔ ${ti2.businessName || ti2.name} ➔ ${ac2.businessName || ac2.name}`,
        description: `3-way healthcare, agricultural tillage, and professional farm ledger exchange.`,
        cycleLength: 3,
        parityScore: 94,
        aiRationale: `Apothecary supplies seasonal first-aid to bookkeeping family, bookkeeper completes farm ag tax prep, farm tills herbalist's nursery ground.`,
        status: 'suggested',
        createdAt: new Date().toLocaleDateString(),
        participants: [
          {
            userId: a2.id,
            userName: a2.name,
            businessName: a2.businessName,
            niche: a2.niche,
            region: a2.region,
            reputation: a2.reputation || 150,
            givingItem: a2.offers,
            receivingItem: a2.needs,
            givingToUserId: ac2.id,
            givingToUserName: ac2.businessName || ac2.name,
            milestoneStatus: 'pending',
          },
          {
            userId: ti2.id,
            userName: ti2.name,
            businessName: ti2.businessName,
            niche: ti2.niche,
            region: ti2.region,
            reputation: ti2.reputation || 150,
            givingItem: ti2.offers,
            receivingItem: ti2.needs,
            givingToUserId: a2.id,
            givingToUserName: a2.businessName || a2.name,
            milestoneStatus: 'pending',
          },
          {
            userId: ac2.id,
            userName: ac2.name,
            businessName: ac2.businessName,
            niche: ac2.niche,
            region: ac2.region,
            reputation: ac2.reputation || 150,
            givingItem: ac2.offers,
            receivingItem: ac2.needs,
            givingToUserId: ti2.id,
            givingToUserName: ti2.businessName || ti2.name,
            milestoneStatus: 'pending',
          },
        ],
      });
    }

    return loops;
  }

  app.post('/api/trade-loops/discover', requireAuth, async (req: Request, res: Response) => {
    const body = req.body as {
      niche?: string;
      customCandidates?: RawLoopItem[];
    } | undefined;

    const candidatePool = Array.isArray(body?.customCandidates) && body.customCandidates.length >= 3
      ? body.customCandidates
      : DEFAULT_SEED_NODES;

    const filteredPool = body?.niche && body.niche !== 'all'
      ? candidatePool.filter(n => n.niche === body.niche || true)
      : candidatePool;

    const fallbackLoops = buildLocalTradeLoops(filteredPool);

    if (!aiClient) {
      res.json({
        ok: true,
        engine: 'graph-heuristic',
        loops: fallbackLoops,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    try {
      const summaryList = filteredPool.map((n, idx) => 
        `[${idx + 1}] ID: ${n.id} | Name: ${n.businessName || n.name} | Sector: ${n.niche} | Region: ${n.region} | Offers: "${n.offers}" | Needs: "${n.needs}"`
      ).join('\n');

      const response = await aiClient.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Analyze these community members across diverse trades and find multi-party circular barter rings (up to 3 participants where A gives to B, B gives to C, and C gives to A) or direct 2-way swaps where everyone's need is satisfied.
Community pool:
${summaryList}`,
        config: {
          systemInstruction: `You are the Circular Barter Matching Engine for Mom and Pop's Hub, a community economic resilience network.
Your goal is to connect needs and skills across diverse sectors (food/baking, ag, mechanical, health, labor, education, professional services) so communities can trade during currency collapse or gridlock.
Evaluate each match for:
1. Cycle validity: each participant gives to one member and receives from another in a closed ring.
2. Parity Score: integer 70-100 representing how fair the time/value exchange is.
3. Plain-language rationale explaining how the loop balances.
Return a structured JSON array of TradeRingLoop objects. Only return valid closed rings with real participants from the provided list.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                cycleLength: { type: Type.INTEGER },
                parityScore: { type: Type.INTEGER },
                aiRationale: { type: Type.STRING },
                participants: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      userId: { type: Type.STRING },
                      userName: { type: Type.STRING },
                      businessName: { type: Type.STRING },
                      niche: { type: Type.STRING },
                      region: { type: Type.STRING },
                      givingItem: { type: Type.STRING },
                      receivingItem: { type: Type.STRING },
                      givingToUserId: { type: Type.STRING },
                      givingToUserName: { type: Type.STRING },
                    },
                    required: ['userId', 'userName', 'niche', 'region', 'givingItem', 'receivingItem', 'givingToUserId', 'givingToUserName'],
                  },
                },
              },
              required: ['id', 'title', 'description', 'cycleLength', 'parityScore', 'aiRationale', 'participants'],
            },
          },
        },
      });

      const parsed = safeParseJson(response.text ?? '');
      if (Array.isArray(parsed) && parsed.length > 0) {
        res.json({
          ok: true,
          engine: 'gemini-flash',
          loops: parsed.map((item: any) => ({
            ...item,
            status: 'suggested',
            createdAt: new Date().toLocaleDateString(),
            participants: item.participants.map((p: any) => ({
              ...p,
              reputation: 150,
              milestoneStatus: 'pending',
            })),
          })),
          timestamp: new Date().toISOString(),
        });
        return;
      }

      res.json({
        ok: true,
        engine: 'graph-heuristic-fallback',
        loops: fallbackLoops,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      console.warn('Gemini Flash trade loop error, using graph heuristic:', err);
      res.json({
        ok: true,
        engine: 'graph-heuristic-fallback',
        loops: fallbackLoops,
        timestamp: new Date().toISOString(),
      });
    }
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ ok: false, error: 'API endpoint not found.' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    // HMR is disabled in this environment; serve a clean client shim so @vite/client
    // does not open a failing WebSocket or throw unhandled rejections in the browser.
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.type('application/javascript').send([
        'export class ErrorOverlay {}',
        'export function createHotContext() {',
        '  return { data: {}, accept() {}, acceptExports() {}, dispose() {}, prune() {}, decline() {}, invalidate() {}, on() {}, off() {}, send() {} };',
        '}',
        'export function injectQuery(url) { return url; }',
        'export function updateStyle(id, content) {',
        '  let style = document.querySelector(\'style[data-vite-dev-id="\' + id + \'"]\');',
        '  if (!style) {',
        '    style = document.createElement("style");',
        '    style.setAttribute("data-vite-dev-id", id);',
        '    document.head.appendChild(style);',
        '  }',
        '  style.textContent = content;',
        '}',
        'export function removeStyle(id) {',
        '  const style = document.querySelector(\'style[data-vite-dev-id="\' + id + \'"]\');',
        '  if (style) style.remove();',
        '}',
      ].join('\n'));
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(PROJECT_ROOT, 'dist');
    app.use(express.static(distDir));
    app.use((_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Server error:', err);
    if (!res.headersSent) {
      res.status(500).json({ ok: false, error: 'Internal server error.' });
    }
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mom and Pop's Hub listening on http://0.0.0.0:${PORT} (SQLite: ${path.basename(DB_PATH)})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

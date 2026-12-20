import express from 'express';
import type { Request, Response } from 'express';
import { DatabaseSync } from 'node:sqlite';
import { AuthenticatedRequest } from './auth.ts';

function sanitizeText(raw: unknown, maxLength: number): string {
  if (typeof raw !== 'string') return '';
  const stripped = raw.replace(/<[^>]*>?/gm, '');
  return stripped.trim().slice(0, maxLength);
}

export function setupListingsAndMessages(app: express.Application, db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS listings (
      id TEXT PRIMARY KEY,
      owner_user_id TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('offer', 'need')),
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      general_area TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      thread_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  // Migration from legacy JSON sync collections if tables are empty
  try {
    const listingCount = (db.prepare('SELECT COUNT(*) as cnt FROM listings').get() as { cnt: number }).cnt;
    if (listingCount === 0) {
      // Migrate marketplace listings
      const mktRow = db.prepare("SELECT payload_json FROM hub_collections WHERE collection_key = 'nexus_marketplace_listings'").get() as { payload_json?: string } | undefined;
      if (mktRow?.payload_json) {
        const items = JSON.parse(mktRow.payload_json);
        if (Array.isArray(items)) {
          const insertStmt = db.prepare(`
            INSERT OR IGNORE INTO listings (id, owner_user_id, type, title, description, category, general_area, status, created_at)
            VALUES (?, ?, 'offer', ?, ?, ?, ?, ?, ?)
          `);
          for (const item of items) {
            insertStmt.run(
              String(item.id || `lst_${Math.random()}`),
              String(item.sellerId || item.userId || 'system'),
              sanitizeText(item.title, 120),
              sanitizeText(item.description, 2000),
              sanitizeText(item.category || 'General', 100),
              sanitizeText(item.location?.city || item.region || 'Local', 100),
              item.isSold ? 'sold' : 'active',
              String(item.createdAt || new Date().toISOString())
            );
          }
        }
      }

      // Migrate ISO requests
      const isoRow = db.prepare("SELECT payload_json FROM hub_collections WHERE collection_key = 'nexus_iso_requests'").get() as { payload_json?: string } | undefined;
      if (isoRow?.payload_json) {
        const items = JSON.parse(isoRow.payload_json);
        if (Array.isArray(items)) {
          const insertStmt = db.prepare(`
            INSERT OR IGNORE INTO listings (id, owner_user_id, type, title, description, category, general_area, status, created_at)
            VALUES (?, ?, 'need', ?, ?, ?, ?, ?, ?)
          `);
          for (const item of items) {
            insertStmt.run(
              String(item.id || `iso_${Math.random()}`),
              String(item.userId || 'system'),
              sanitizeText(item.title, 120),
              sanitizeText(item.description, 2000),
              sanitizeText(item.niche || 'General', 100),
              sanitizeText(item.region || 'Local', 100),
              item.status === 'completed' ? 'completed' : 'active',
              String(item.createdAt || new Date().toISOString())
            );
          }
        }
      }
    }

    const messageCount = (db.prepare('SELECT COUNT(*) as cnt FROM messages').get() as { cnt: number }).cnt;
    if (messageCount === 0) {
      const inqRow = db.prepare("SELECT payload_json FROM hub_collections WHERE collection_key = 'nexus_member_inquiries'").get() as { payload_json?: string } | undefined;
      if (inqRow?.payload_json) {
        const items = JSON.parse(inqRow.payload_json);
        if (Array.isArray(items)) {
          const insertMsgStmt = db.prepare(`
            INSERT OR IGNORE INTO messages (id, thread_id, sender_id, body, created_at)
            VALUES (?, ?, ?, ?, ?)
          `);
          for (const item of items) {
            const threadId = item.isoId ? `thread_iso_${item.isoId}` : `thread_${[item.senderId || 'user', item.recipientId].sort().join('_')}`;
            insertMsgStmt.run(
              String(item.id || `msg_${Math.random()}`),
              String(threadId),
              String(item.senderId || item.senderEmail || 'system'),
              sanitizeText(item.message || item.subject, 2000),
              String(item.createdAt || new Date().toISOString())
            );
          }
        }
      }
    }
  } catch (err) {
    console.error('Migration error:', err);
  }

  // --- LISTINGS CRUD ---

  // POST /api/listings
  app.post('/api/listings', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({ ok: false, error: 'Unauthorized' });
        return;
      }
      const { type, title, description, category, generalArea } = req.body || {};
      const cleanType = type === 'need' ? 'need' : 'offer';
      const cleanTitle = sanitizeText(title, 120);
      const cleanDesc = sanitizeText(description, 2000);
      const cleanCat = sanitizeText(category || 'General', 100);
      const cleanArea = sanitizeText(generalArea || 'Local', 100);

      if (!cleanTitle || !cleanDesc) {
        res.status(400).json({ ok: false, error: 'Title and description are required (max 120 and 2000 chars respectively).' });
        return;
      }

      const id = `lst_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const createdAt = new Date().toISOString();

      db.prepare(`
        INSERT INTO listings (id, owner_user_id, type, title, description, category, general_area, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)
      `).run(id, req.user.id, cleanType, cleanTitle, cleanDesc, cleanCat, cleanArea, createdAt);

      const created = db.prepare('SELECT * FROM listings WHERE id = ?').get(id);
      res.json({ ok: true, listing: created });
    } catch (err) {
      console.error('Create listing error:', err);
      res.status(500).json({ ok: false, error: 'Internal server error' });
    }
  });

  // GET /api/listings (search with limit/offset paging)
  app.get('/api/listings', (req: Request, res: Response): void => {
    try {
      const { q, type, category, area, limit = '20', offset = '0' } = req.query;
      const lim = Math.max(1, Math.min(100, parseInt(String(limit), 10) || 20));
      const off = Math.max(0, parseInt(String(offset), 10) || 0);

      let query = 'SELECT * FROM listings WHERE 1=1';
      const params: any[] = [];

      if (type && (type === 'offer' || type === 'need')) {
        query += ' AND type = ?';
        params.push(String(type));
      }
      if (category && typeof category === 'string' && category.trim()) {
        query += ' AND category LIKE ?';
        params.push(`%${category.trim()}%`);
      }
      if (area && typeof area === 'string' && area.trim()) {
        query += ' AND general_area LIKE ?';
        params.push(`%${area.trim()}%`);
      }
      if (q && typeof q === 'string' && q.trim()) {
        query += ' AND (title LIKE ? OR description LIKE ?)';
        const term = `%${q.trim()}%`;
        params.push(term, term);
      }

      query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
      params.push(lim, off);

      const items = db.prepare(query).all(...(params as any));
      res.json({ ok: true, listings: items, limit: lim, offset: off });
    } catch (err) {
      console.error('Get listings error:', err);
      res.status(500).json({ ok: false, error: 'Internal server error' });
    }
  });

  // PUT /api/listings/:id (owner or admin only)
  app.put('/api/listings/:id', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({ ok: false, error: 'Unauthorized' });
        return;
      }
      const listingId = String(req.params.id);
      const existing = db.prepare('SELECT * FROM listings WHERE id = ?').get(listingId) as any;
      if (!existing) {
        res.status(404).json({ ok: false, error: 'Listing not found' });
        return;
      }

      const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin';
      if (existing.owner_user_id !== req.user.id && !isAdmin) {
        res.status(403).json({ ok: false, error: 'Forbidden: Only the owner or an admin can edit this listing.' });
        return;
      }

      const { title, description, category, generalArea, status } = req.body || {};
      const cleanTitle = title !== undefined ? sanitizeText(title, 120) : existing.title;
      const cleanDesc = description !== undefined ? sanitizeText(description, 2000) : existing.description;
      const cleanCat = category !== undefined ? sanitizeText(category, 100) : existing.category;
      const cleanArea = generalArea !== undefined ? sanitizeText(generalArea, 100) : existing.general_area;
      const cleanStatus = status !== undefined ? String(status) : existing.status;

      db.prepare(`
        UPDATE listings
        SET title = ?, description = ?, category = ?, general_area = ?, status = ?
        WHERE id = ?
      `).run(cleanTitle, cleanDesc, cleanCat, cleanArea, cleanStatus, listingId);

      const updated = db.prepare('SELECT * FROM listings WHERE id = ?').get(listingId);
      res.json({ ok: true, listing: updated });
    } catch (err) {
      console.error('Update listing error:', err);
      res.status(500).json({ ok: false, error: 'Internal server error' });
    }
  });

  // DELETE /api/listings/:id (owner or admin only)
  app.delete('/api/listings/:id', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({ ok: false, error: 'Unauthorized' });
        return;
      }
      const listingId = String(req.params.id);
      const existing = db.prepare('SELECT * FROM listings WHERE id = ?').get(listingId) as any;
      if (!existing) {
        res.status(404).json({ ok: false, error: 'Listing not found' });
        return;
      }

      const isAdmin = req.user.role === 'admin' || req.user.role === 'superadmin';
      if (existing.owner_user_id !== req.user.id && !isAdmin) {
        res.status(403).json({ ok: false, error: 'Forbidden: Only the owner or an admin can delete this listing.' });
        return;
      }

      db.prepare('DELETE FROM listings WHERE id = ?').run(listingId);
      res.json({ ok: true, deletedId: listingId });
    } catch (err) {
      console.error('Delete listing error:', err);
      res.status(500).json({ ok: false, error: 'Internal server error' });
    }
  });

  // --- MESSAGES / THREADS ---

  // POST /api/messages
  app.post('/api/messages', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({ ok: false, error: 'Unauthorized' });
        return;
      }
      const { threadId, body } = req.body || {};
      const cleanThreadId = typeof threadId === 'string' ? threadId.trim() : '';
      const cleanBody = sanitizeText(body, 2000);

      if (!cleanThreadId || !cleanBody) {
        res.status(400).json({ ok: false, error: 'threadId and body are required (max 2000 chars).' });
        return;
      }

      const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const createdAt = new Date().toISOString();

      db.prepare(`
        INSERT INTO messages (id, thread_id, sender_id, body, created_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(msgId, cleanThreadId, req.user.id, cleanBody, createdAt);

      const created = db.prepare('SELECT * FROM messages WHERE id = ?').get(msgId);
      res.json({ ok: true, message: created });
    } catch (err) {
      console.error('Send message error:', err);
      res.status(500).json({ ok: false, error: 'Internal server error' });
    }
  });

  // GET /api/messages/threads (list threads for user)
  app.get('/api/messages/threads', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({ ok: false, error: 'Unauthorized' });
        return;
      }
      const userId = req.user.id;
      const rows = db.prepare(`
        SELECT thread_id, MAX(created_at) as last_activity
        FROM messages
        WHERE thread_id LIKE ? OR sender_id = ?
        GROUP BY thread_id
        ORDER BY last_activity DESC
      `).all(`%${userId}%`, userId);

      res.json({ ok: true, threads: rows });
    } catch (err) {
      console.error('Get threads error:', err);
      res.status(500).json({ ok: false, error: 'Internal server error' });
    }
  });

  // GET /api/messages/threads/:threadId (get messages in a thread)
  app.get('/api/messages/threads/:threadId', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({ ok: false, error: 'Unauthorized' });
        return;
      }
      const threadId = String(req.params.threadId);
      const messages = db.prepare(`
        SELECT * FROM messages WHERE thread_id = ? ORDER BY created_at ASC
      `).all(threadId);

      res.json({ ok: true, threadId, messages });
    } catch (err) {
      console.error('Get thread messages error:', err);
      res.status(500).json({ ok: false, error: 'Internal server error' });
    }
  });
}

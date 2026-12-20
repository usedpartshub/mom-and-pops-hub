import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    displayName: string;
    role: string;
  };
}

// Password hashing using node:crypto.scrypt
function hashPassword(password: string): Promise<{ hash: string; salt: string }> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, derivedKey) => {
      if (err) reject(err);
      resolve({ hash: derivedKey.toString('hex'), salt });
    });
  });
}

function verifyPassword(password: string, hash: string, salt: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, derivedKey) => {
      if (err) reject(err);
      try {
        const hashBuffer = Buffer.from(hash, 'hex');
        const derivedBuffer = Buffer.from(derivedKey.toString('hex'), 'hex');
        if (hashBuffer.length !== derivedBuffer.length) {
          resolve(false);
          return;
        }
        resolve(crypto.timingSafeEqual(hashBuffer, derivedBuffer));
      } catch {
        resolve(false);
      }
    });
  });
}

function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

function parseCookies(req: Request): Record<string, string> {
  const list: Record<string, string> = {};
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return list;

  cookieHeader.split(';').forEach((cookie) => {
    const parts = cookie.split('=');
    if (parts.length >= 2) {
      const name = parts[0].trim();
      const val = parts.slice(1).join('=').trim();
      list[name] = decodeURIComponent(val);
    }
  });
  return list;
}

export function setupAuth(app: express.Application, db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      display_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );
  `);

  const insertUserStmt = db.prepare(`
    INSERT INTO users (id, email, password_hash, salt, display_name, role, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const selectUserByEmailStmt = db.prepare('SELECT * FROM users WHERE email = ?');
  const selectUserByIdStmt = db.prepare('SELECT * FROM users WHERE id = ?');
  const countUsersStmt = db.prepare('SELECT COUNT(*) as count FROM users');
  const insertSessionStmt = db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)');
  const selectSessionStmt = db.prepare('SELECT * FROM sessions WHERE token_hash = ?');
  const deleteSessionStmt = db.prepare('DELETE FROM sessions WHERE token_hash = ?');

  // Helper to get user from request session cookie
  async function getUserFromReq(req: Request): Promise<any | null> {
    const cookies = parseCookies(req);
    const token = cookies['nexus_session'];
    if (!token) return null;

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const sessionRow = selectSessionStmt.get(tokenHash) as { user_id: string; expires_at: string } | undefined;
    if (!sessionRow) return null;

    if (new Date(sessionRow.expires_at) < new Date()) {
      deleteSessionStmt.run(tokenHash);
      return null;
    }

    const userRow = selectUserByIdStmt.get(sessionRow.user_id) as any;
    if (!userRow) return null;

    return {
      id: userRow.id,
      email: userRow.email,
      displayName: userRow.display_name,
      role: userRow.role,
    };
  }

  // Middleware: requireAuth
  const requireAuth = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    const user = await getUserFromReq(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Unauthorized: Please log in.' });
      return;
    }
    req.user = user;
    next();
  };

  // Middleware: requireAdmin
  const requireAdmin = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    const user = await getUserFromReq(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Unauthorized: Please log in.' });
      return;
    }
    const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const isAdminRole = user.role === 'admin' || user.role === 'superadmin';
    const isEnvAdmin = adminEmail && user.email.toLowerCase() === adminEmail;

    if (!isAdminRole && !isEnvAdmin) {
      res.status(403).json({ ok: false, error: 'Forbidden: Admin access required.' });
      return;
    }
    req.user = user;
    next();
  };

  // POST /api/auth/register
  app.post('/api/auth/register', async (req: Request, res: Response) => {
    try {
      const { email, password, displayName } = req.body || {};
      const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
      const cleanPassword = typeof password === 'string' ? password : '';
      const cleanName = typeof displayName === 'string' ? displayName.trim() : cleanEmail.split('@')[0];

      if (!isValidEmail(cleanEmail)) {
        res.status(400).json({ ok: false, error: 'Invalid email format.' });
        return;
      }
      if (cleanPassword.length < 10) {
        res.status(400).json({ ok: false, error: 'Password must be at least 10 characters long.' });
        return;
      }

      const existing = selectUserByEmailStmt.get(cleanEmail);
      if (existing) {
        res.status(400).json({ ok: false, error: 'An account with this email already exists.' });
        return;
      }

      const { hash, salt } = await hashPassword(cleanPassword);
      const userId = `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const createdAt = new Date().toISOString();

      // Check if this is the first user or matches ADMIN_EMAIL
      const userCountRes = countUsersStmt.get() as { count: number };
      const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
      let role = 'member';
      if (userCountRes.count === 0 || (adminEmail && cleanEmail === adminEmail)) {
        role = 'superadmin';
      }

      insertUserStmt.run(userId, cleanEmail, hash, salt, cleanName || 'User', role, createdAt);

      // Create session
      const token = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
      insertSessionStmt.run(tokenHash, userId, expiresAt);

      const isProd = process.env.NODE_ENV === 'production';
      res.setHeader(
        'Set-Cookie',
        `nexus_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${14 * 24 * 60 * 60}; ${isProd ? 'Secure;' : ''}`
      );

      res.json({
        ok: true,
        user: { id: userId, email: cleanEmail, displayName: cleanName || 'User', role },
      });
    } catch (err) {
      console.error('Register error:', err);
      res.status(500).json({ ok: false, error: 'Internal server error during registration.' });
    }
  });

  // POST /api/auth/login
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    try {
      const { email, password } = req.body || {};
      const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
      const cleanPassword = typeof password === 'string' ? password : '';

      const genericError = { ok: false, error: 'Invalid email or password.' };

      if (!cleanEmail || !cleanPassword) {
        res.status(401).json(genericError);
        return;
      }

      const userRow = selectUserByEmailStmt.get(cleanEmail) as any;
      if (!userRow) {
        res.status(401).json(genericError);
        return;
      }

      const match = await verifyPassword(cleanPassword, userRow.password_hash, userRow.salt);
      if (!match) {
        res.status(401).json(genericError);
        return;
      }

      // If matches ADMIN_EMAIL env, ensure role is superadmin
      let currentRole = userRow.role;
      const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
      if (adminEmail && cleanEmail === adminEmail && currentRole !== 'superadmin') {
        currentRole = 'superadmin';
        db.prepare('UPDATE users SET role = ? WHERE id = ?').run('superadmin', userRow.id);
      }

      // Create session
      const token = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
      insertSessionStmt.run(tokenHash, userRow.id, expiresAt);

      const isProd = process.env.NODE_ENV === 'production';
      res.setHeader(
        'Set-Cookie',
        `nexus_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${14 * 24 * 60 * 60}; ${isProd ? 'Secure;' : ''}`
      );

      res.json({
        ok: true,
        user: {
          id: userRow.id,
          email: userRow.email,
          displayName: userRow.display_name,
          role: currentRole,
        },
      });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ ok: false, error: 'Internal server error during login.' });
    }
  });

  // POST /api/auth/logout
  app.post('/api/auth/logout', (req: Request, res: Response) => {
    try {
      const cookies = parseCookies(req);
      const token = cookies['nexus_session'];
      if (token) {
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
        deleteSessionStmt.run(tokenHash);
      }

      res.setHeader('Set-Cookie', 'nexus_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0;');
      res.json({ ok: true });
    } catch (err) {
      console.error('Logout error:', err);
      res.status(500).json({ ok: false, error: 'Internal server error during logout.' });
    }
  });

  // GET /api/auth/me
  app.get('/api/auth/me', async (req: Request, res: Response) => {
    try {
      const user = await getUserFromReq(req);
      if (!user) {
        res.status(401).json({ ok: false, error: 'Not authenticated.' });
        return;
      }
      res.json({ ok: true, user });
    } catch (err) {
      console.error('Auth me error:', err);
      res.status(500).json({ ok: false, error: 'Internal server error.' });
    }
  });

  return { requireAuth, requireAdmin };
}

import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';

const email = process.argv[2];
if (!email) {
  console.error('Usage: npx tsx scripts/make-admin.ts <email>');
  process.exit(1);
}

const dbDir = path.resolve(process.cwd(), 'data');
fs.mkdirSync(dbDir, { recursive: true });
const dbPath = path.resolve(dbDir, 'hub.sqlite');
const db = new DatabaseSync(dbPath);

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
`);

const cleanEmail = email.trim().toLowerCase();
const existing = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);

if (existing) {
  db.prepare('UPDATE users SET role = ? WHERE email = ?').run('superadmin', cleanEmail);
  console.log(`Successfully promoted ${cleanEmail} to superadmin.`);
} else {
  const userId = crypto.randomUUID();
  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = crypto.randomBytes(32).toString('hex');
  const createdAt = new Date().toISOString();
  db.prepare(`
    INSERT INTO users (id, email, password_hash, salt, display_name, role, created_at)
    VALUES (?, ?, ?, ?, ?, 'superadmin', ?)
  `).run(userId, cleanEmail, passwordHash, salt, 'Superadmin', createdAt);
  console.log(`Created and promoted ${cleanEmail} as superadmin.`);
}

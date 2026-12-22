import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';

const PROJECT_ROOT = path.resolve(process.cwd());
const DATA_DIR = path.resolve(PROJECT_ROOT, 'data');
const DEFAULT_DB_PATH = path.resolve(DATA_DIR, 'hub.sqlite');

function resolveSafeDbPath(rawEnvPath: string | undefined): string {
  if (!rawEnvPath || !rawEnvPath.trim()) {
    return DEFAULT_DB_PATH;
  }
  const candidate = path.resolve(PROJECT_ROOT, rawEnvPath.trim());
  const isInsideProject =
    candidate === PROJECT_ROOT || candidate.startsWith(PROJECT_ROOT + path.sep);
  if (!isInsideProject) {
    return DEFAULT_DB_PATH;
  }
  return candidate;
}

const email = process.argv[2];
if (!email) {
  console.error('Usage: npx tsx scripts/make-admin.ts <email>');
  process.exit(1);
}

const dbPath = resolveSafeDbPath(process.env.NEXUS_DB_PATH);
if (!fs.existsSync(dbPath)) {
  console.error('No account with that email. Register in the app first.');
  process.exit(1);
}

const db = new DatabaseSync(dbPath);
const cleanEmail = email.trim().toLowerCase();
const existing = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail) as any;

if (!existing) {
  console.error('No account with that email. Register in the app first.');
  process.exit(1);
}

db.prepare('UPDATE users SET role = ? WHERE email = ?').run('superadmin', cleanEmail);
console.log(`Successfully promoted ${cleanEmail} to superadmin.`);

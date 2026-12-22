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

const dbPath = resolveSafeDbPath(process.env.NEXUS_DB_PATH);
if (!fs.existsSync(dbPath)) {
  console.log('No database found at:', dbPath);
  process.exit(0);
}

const db = new DatabaseSync(dbPath);
try {
  const users = db.prepare('SELECT email, display_name, role FROM users').all() as any[];
  if (users.length === 0) {
    console.log('No users registered in the database.');
  } else {
    console.log('Registered Users:');
    for (const u of users) {
      console.log(`- Email: ${u.email} | Name: ${u.display_name} | Role: ${u.role}`);
    }
  }
} catch {
  console.log('Users table does not exist yet or database is empty.');
}

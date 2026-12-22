import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';

const email = process.argv[2];
if (!email) {
  console.error('Usage: npx tsx scripts/make-admin.ts <email>');
  process.exit(1);
}

const dbPath = path.resolve(process.cwd(), 'data', 'hub.sqlite');
const db = new DatabaseSync(dbPath);

const stmt = db.prepare('UPDATE users SET role = ? WHERE email = ?');
const res = stmt.run('superadmin', email.trim().toLowerCase());

if (Number(res.changes) > 0) {
  console.log(`Successfully promoted ${email} to superadmin.`);
} else {
  console.error(`User with email ${email} not found in database.`);
  process.exit(1);
}

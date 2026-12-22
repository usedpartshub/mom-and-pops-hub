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
const hasYesFlag = process.argv.includes('--yes');

if (!hasYesFlag) {
  console.error('ERROR: To reset the test database and delete all data, you must provide the --yes flag.');
  console.error('Usage: npx tsx scripts/reset-test-db.ts --yes');
  process.exit(1);
}

const filesToDelete = [
  dbPath,
  `${dbPath}-wal`,
  `${dbPath}-shm`,
];

let deletedCount = 0;
for (const filePath of filesToDelete) {
  if (fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
      console.log(`Deleted: ${path.basename(filePath)}`);
      deletedCount++;
    } catch (err) {
      console.error(`Failed to delete ${filePath}:`, err);
    }
  }
}

if (deletedCount === 0) {
  console.log('No existing database files found to delete.');
} else {
  console.log('Database successfully reset.');
}

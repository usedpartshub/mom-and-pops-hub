import {
  SHARED_COLLECTION_KEYS,
  BACKUP_COLLECTION_KEYS,
  isAllowedCollectionKey,
  isBackupCollectionKey,
} from './hubKeys.ts';

export interface HubSyncStatus {
  connected: boolean;
  engine: string;
  syncedCollections: number;
  lastSyncedAt: string | null;
  syncing: boolean;
  error: string | null;
}

export interface HubBackupPayload {
  format: 'mom-and-pops-hub-backup';
  version: number;
  exportedAt: string;
  engine: string;
  collections: Record<string, unknown>;
}

const originalSetItem = Storage.prototype.setItem;
let bridgeInstalled = false;
let isApplyingServerSync = false;
let bootstrapComplete = false;
let inFlightHydration: Promise<boolean> | null = null;

const lastSyncedSerialized = new Map<string, string>();
const debounceTimers = new Map<string, number>();

let currentStatus: HubSyncStatus = {
  connected: false,
  engine: 'localStorage',
  syncedCollections: 0,
  lastSyncedAt: null,
  syncing: false,
  error: null,
};

const statusListeners = new Set<(status: HubSyncStatus) => void>();

function updateStatus(patch: Partial<HubSyncStatus>) {
  currentStatus = { ...currentStatus, ...patch };
  for (const listener of statusListeners) {
    try {
      listener(currentStatus);
    } catch {
      // Ignore listener errors
    }
  }
}

export function getSyncStatus(): HubSyncStatus {
  return currentStatus;
}

export function subscribeSyncStatus(listener: (status: HubSyncStatus) => void): () => void {
  statusListeners.add(listener);
  listener(currentStatus);
  return () => {
    statusListeners.delete(listener);
  };
}

function isNonEmptyCollection(parsed: unknown): boolean {
  if (Array.isArray(parsed)) return parsed.length > 0;
  if (parsed && typeof parsed === 'object') return Object.keys(parsed).length > 0;
  return false;
}

async function putCollection(key: string, serialized: string): Promise<boolean> {
  try {
    const parsed = JSON.parse(serialized);
    const res = await fetch(`/api/sync/${encodeURIComponent(key)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payload: parsed }),
    });
    if (!res.ok) {
      updateStatus({ error: `Sync failed (${res.status}) for ${key}` });
      return false;
    }
    lastSyncedSerialized.set(key, serialized);
    updateStatus({
      connected: true,
      engine: 'node:sqlite',
      lastSyncedAt: new Date().toISOString(),
      error: null,
    });
    return true;
  } catch {
    updateStatus({ connected: false, error: 'Offline: changes saved locally.' });
    return false;
  }
}

function scheduleCollectionSync(key: string, serialized: string) {
  if (lastSyncedSerialized.get(key) === serialized) return;

  const existingTimer = debounceTimers.get(key);
  if (existingTimer !== undefined) {
    window.clearTimeout(existingTimer);
  }

  const timer = window.setTimeout(() => {
    debounceTimers.delete(key);
    void putCollection(key, serialized);
  }, 300);

  debounceTimers.set(key, timer);
}

export function installLocalStorageSyncBridge(): void {
  if (bridgeInstalled || typeof window === 'undefined') return;
  bridgeInstalled = true;

  Storage.prototype.setItem = function patchedSetItem(key: string, value: string) {
    originalSetItem.call(this, key, value);
    if (
      this === window.localStorage &&
      !isApplyingServerSync &&
      bootstrapComplete &&
      isAllowedCollectionKey(key)
    ) {
      scheduleCollectionSync(key, String(value));
    }
  };
}

export async function hydrateHubFromServer(options?: {
  timeoutMs?: number;
  forceRefresh?: boolean;
}): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  installLocalStorageSyncBridge();

  if (inFlightHydration && !options?.forceRefresh) {
    return inFlightHydration;
  }

  const timeoutMs = options?.timeoutMs ?? 2500;
  const run = (async (): Promise<boolean> => {
    updateStatus({ syncing: true, error: null });
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);

    try {
      const localPreSnapshot: Record<string, unknown> = {};
      for (const key of SHARED_COLLECTION_KEYS) {
        const raw = window.localStorage.getItem(key);
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            if (isNonEmptyCollection(parsed)) {
              localPreSnapshot[key] = parsed;
            }
          } catch {
            // Skip malformed local entry
          }
        }
      }

      const res = await fetch('/api/sync/bootstrap', {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = (await res.json()) as {
        ok?: boolean;
        engine?: string;
        collections?: Record<string, { payload: unknown; updatedAt: string; itemCount: number }>;
      };

      const serverCollections = data.collections ?? {};
      const updatedKeys: string[] = [];

      isApplyingServerSync = true;
      try {
        for (const key of SHARED_COLLECTION_KEYS) {
          const entry = serverCollections[key];
          if (entry && entry.payload !== undefined) {
            const serialized = JSON.stringify(entry.payload);
            const prevLocal = window.localStorage.getItem(key);
            lastSyncedSerialized.set(key, serialized);
            if (prevLocal !== serialized) {
              originalSetItem.call(window.localStorage, key, serialized);
              updatedKeys.push(key);
            }
          }
        }
      } finally {
        isApplyingServerSync = false;
      }

      // Seed any pre-existing non-empty browser collections that don't exist in SQLite yet
      const seedPayload: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(localPreSnapshot)) {
        if (!serverCollections[key]) {
          seedPayload[key] = value;
        }
      }

      if (Object.keys(seedPayload).length > 0) {
        try {
          const seedRes = await fetch('/api/sync/seed', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ collections: seedPayload }),
          });
          if (seedRes.ok) {
            for (const [key, value] of Object.entries(seedPayload)) {
              lastSyncedSerialized.set(key, JSON.stringify(value));
            }
          }
        } catch {
          // Non-fatal seed error
        }
      }

      const syncedCount = Object.keys(serverCollections).length + Object.keys(seedPayload).length;
      updateStatus({
        connected: true,
        engine: data.engine || 'node:sqlite',
        syncedCollections: syncedCount,
        lastSyncedAt: new Date().toISOString(),
        syncing: false,
        error: null,
      });

      if (updatedKeys.length > 0) {
        window.dispatchEvent(
          new CustomEvent('nexus:sync-hydrated', { detail: { keys: updatedKeys } })
        );
      }

      return true;
    } catch {
      updateStatus({
        connected: false,
        engine: 'localStorage (offline fallback)',
        syncing: false,
      });
      return false;
    } finally {
      window.clearTimeout(timer);
      bootstrapComplete = true;
      inFlightHydration = null;
    }
  })();

  inFlightHydration = run;
  return run;
}

export async function exportFullHubBackup(): Promise<HubBackupPayload> {
  const collections: Record<string, unknown> = {};
  let engine = 'localStorage';

  // Pull server snapshot first if online
  try {
    const res = await fetch('/api/backup/export', {
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const serverData = (await res.json()) as {
        engine?: string;
        collections?: Record<string, unknown>;
      };
      if (serverData.collections && typeof serverData.collections === 'object') {
        Object.assign(collections, serverData.collections);
        engine = serverData.engine || 'node:sqlite';
      }
    }
  } catch {
    // Fallback strictly to localStorage
  }

  // Merge any local collections (shared unsynced or personal backup keys)
  for (const key of BACKUP_COLLECTION_KEYS) {
    if (collections[key] === undefined) {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        try {
          collections[key] = JSON.parse(raw);
        } catch {
          // Skip invalid JSON
        }
      }
    }
  }

  return {
    format: 'mom-and-pops-hub-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    engine,
    collections,
  };
}

export async function importFullHubBackup(
  rawJson: string,
  mode: 'merge' | 'replace' = 'merge'
): Promise<{ importedKeys: string[]; serverSynced: boolean }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Selected file is not valid JSON.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Backup file must be a JSON object.');
  }

  const record = parsed as Record<string, unknown>;
  const rawCollections =
    record.collections && typeof record.collections === 'object' && !Array.isArray(record.collections)
      ? (record.collections as Record<string, unknown>)
      : record;

  const validatedCollections: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(rawCollections)) {
    if (!isBackupCollectionKey(key)) continue;
    if (value !== null && typeof value === 'object') {
      validatedCollections[key] = value;
    }
  }

  const importedKeys = Object.keys(validatedCollections);
  if (importedKeys.length === 0) {
    throw new Error('No recognized Hub collections were found in this backup file.');
  }

  isApplyingServerSync = true;
  try {
    if (mode === 'replace') {
      for (const key of BACKUP_COLLECTION_KEYS) {
        window.localStorage.removeItem(key);
        lastSyncedSerialized.delete(key);
      }
    }
    for (const [key, value] of Object.entries(validatedCollections)) {
      const serialized = JSON.stringify(value);
      originalSetItem.call(window.localStorage, key, serialized);
      if (isAllowedCollectionKey(key)) {
        lastSyncedSerialized.set(key, serialized);
      }
    }
  } finally {
    isApplyingServerSync = false;
  }

  let serverSynced = false;
  const sharedToImport: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(validatedCollections)) {
    if (isAllowedCollectionKey(key)) {
      sharedToImport[key] = value;
    }
  }

  try {
    const res = await fetch('/api/backup/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ collections: sharedToImport, mode }),
    });
    if (res.ok) {
      serverSynced = true;
      updateStatus({
        connected: true,
        engine: 'node:sqlite',
        syncedCollections: Object.keys(sharedToImport).length,
        lastSyncedAt: new Date().toISOString(),
        error: null,
      });
    }
  } catch {
    serverSynced = false;
  }

  window.dispatchEvent(
    new CustomEvent('nexus:sync-hydrated', { detail: { keys: importedKeys } })
  );

  return { importedKeys, serverSynced };
}

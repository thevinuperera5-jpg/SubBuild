import {
  type ProjectStorageAdapter,
  ProjectStorageException,
  type ProjectSummary,
  type SublyProject,
  SublyProjectSchema,
  migrateAndValidateProject,
  summarizeProject,
} from '../models/project.js';
import { LocalProjectStorage } from './local-project-storage.js';

const DB_NAME = 'subly-local-db';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_RECOVERY = 'recovery';
const STORE_BACKUPS = 'backups';

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: string }).name;
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED';
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

/**
 * Browser IndexedDB project storage with safe backup-on-save, crash recovery snapshots,
 * and automatic fallback to LocalProjectStorage when IndexedDB is unavailable.
 */
export class IndexedDbProjectStorage implements ProjectStorageAdapter {
  private readonly fallback = new LocalProjectStorage();
  private dbPromise: Promise<IDBDatabase> | null = null;

  private isIndexedDbSupported(): boolean {
    return (
      typeof globalThis !== 'undefined' &&
      'indexedDB' in globalThis &&
      globalThis.indexedDB !== undefined &&
      globalThis.indexedDB !== null
    );
  }

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      const req = globalThis.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
          db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_RECOVERY)) {
          db.createObjectStore(STORE_RECOVERY, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_BACKUPS)) {
          db.createObjectStore(STORE_BACKUPS, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
    });
    return this.dbPromise;
  }

  async saveProject(project: SublyProject): Promise<void> {
    if (!this.isIndexedDbSupported()) {
      return this.fallback.saveProject(project);
    }

    const validated = SublyProjectSchema.parse(project);
    try {
      const db = await this.openDb();
      const tx = db.transaction(
        [STORE_PROJECTS, STORE_BACKUPS],
        'readwrite'
      );
      const projectsStore = tx.objectStore(STORE_PROJECTS);
      const backupsStore = tx.objectStore(STORE_BACKUPS);

      const existing = await requestToPromise(projectsStore.get(validated.id));
      if (existing) {
        backupsStore.put(existing);
      }
      projectsStore.put(validated);
      await transactionDone(tx);
    } catch (err) {
      if (isQuotaError(err)) {
        throw new ProjectStorageException(
          'QUOTA_EXCEEDED',
          'Browser IndexedDB storage quota exceeded. Export or delete older projects to free space.'
        );
      }
      throw new ProjectStorageException(
        'FILESYSTEM_ERROR',
        err instanceof Error ? err.message : 'Failed to save project to IndexedDB.'
      );
    }
  }

  async loadProject(id: string): Promise<SublyProject | null> {
    if (!this.isIndexedDbSupported()) {
      return this.fallback.loadProject(id);
    }

    const db = await this.openDb();
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const raw = await requestToPromise(tx.objectStore(STORE_PROJECTS).get(id));
    if (!raw) return null;
    return migrateAndValidateProject(raw);
  }

  async listProjects(): Promise<ProjectSummary[]> {
    if (!this.isIndexedDbSupported()) {
      return this.fallback.listProjects();
    }

    const db = await this.openDb();
    const tx = db.transaction([STORE_PROJECTS, STORE_RECOVERY], 'readonly');
    const allRaw = await requestToPromise(
      tx.objectStore(STORE_PROJECTS).getAll()
    );
    const recoveryKeys = new Set(
      (await requestToPromise(tx.objectStore(STORE_RECOVERY).getAllKeys())).map(
        String
      )
    );

    const summaries: ProjectSummary[] = [];
    for (const raw of allRaw) {
      try {
        const project = migrateAndValidateProject(raw);
        summaries.push(summarizeProject(project, recoveryKeys.has(project.id)));
      } catch {
        // Skip corrupted entries in listing.
      }
    }

    return summaries.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async deleteProject(id: string): Promise<void> {
    if (!this.isIndexedDbSupported()) {
      return this.fallback.deleteProject(id);
    }

    const db = await this.openDb();
    const tx = db.transaction(
      [STORE_PROJECTS, STORE_RECOVERY, STORE_BACKUPS],
      'readwrite'
    );
    tx.objectStore(STORE_PROJECTS).delete(id);
    tx.objectStore(STORE_RECOVERY).delete(id);
    tx.objectStore(STORE_BACKUPS).delete(id);
    await transactionDone(tx);
  }

  async saveRecoverySnapshot(project: SublyProject): Promise<void> {
    if (!this.isIndexedDbSupported()) {
      return this.fallback.saveRecoverySnapshot(project);
    }

    const validated = SublyProjectSchema.parse(project);
    try {
      const db = await this.openDb();
      const tx = db.transaction(STORE_RECOVERY, 'readwrite');
      tx.objectStore(STORE_RECOVERY).put(validated);
      await transactionDone(tx);
    } catch (err) {
      if (isQuotaError(err)) {
        throw new ProjectStorageException(
          'QUOTA_EXCEEDED',
          'Browser storage quota exceeded while saving recovery snapshot.'
        );
      }
      throw new ProjectStorageException(
        'FILESYSTEM_ERROR',
        err instanceof Error
          ? err.message
          : 'Failed to save recovery snapshot.'
      );
    }
  }

  async loadRecoverySnapshot(id: string): Promise<SublyProject | null> {
    if (!this.isIndexedDbSupported()) {
      return this.fallback.loadRecoverySnapshot(id);
    }

    const db = await this.openDb();
    const tx = db.transaction(STORE_RECOVERY, 'readonly');
    const raw = await requestToPromise(tx.objectStore(STORE_RECOVERY).get(id));
    if (!raw) return null;
    try {
      return migrateAndValidateProject(raw);
    } catch {
      return null;
    }
  }

  async clearRecoverySnapshot(id: string): Promise<void> {
    if (!this.isIndexedDbSupported()) {
      return this.fallback.clearRecoverySnapshot(id);
    }

    const db = await this.openDb();
    const tx = db.transaction(STORE_RECOVERY, 'readwrite');
    tx.objectStore(STORE_RECOVERY).delete(id);
    await transactionDone(tx);
  }

  async loadBackup(id: string): Promise<SublyProject | null> {
    if (!this.isIndexedDbSupported()) {
      return this.fallback.loadBackup(id);
    }

    const db = await this.openDb();
    const tx = db.transaction(STORE_BACKUPS, 'readonly');
    const raw = await requestToPromise(tx.objectStore(STORE_BACKUPS).get(id));
    if (!raw) return null;
    try {
      return migrateAndValidateProject(raw);
    } catch {
      return null;
    }
  }

  async restoreFromBackup(id: string): Promise<SublyProject | null> {
    if (!this.isIndexedDbSupported()) {
      return this.fallback.restoreFromBackup(id);
    }

    const backup = await this.loadBackup(id);
    if (!backup) return null;
    await this.saveProject(backup);
    return backup;
  }
}

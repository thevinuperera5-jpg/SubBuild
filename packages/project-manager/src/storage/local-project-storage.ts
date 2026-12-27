import {
  type ProjectStorageAdapter,
  ProjectStorageException,
  type ProjectSummary,
  type SublyProject,
  SublyProjectSchema,
  migrateAndValidateProject,
  summarizeProject,
} from '../models/project.js';

export interface KeyValueStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
  length?: number;
  key?: (index: number) => string | null;
}

const PROJECT_KEY_PREFIX = 'subly:project:';
const RECOVERY_KEY_PREFIX = 'subly:recovery:';
const BACKUP_KEY_PREFIX = 'subly:backup:';
const INDEX_KEY = 'subly:project-index';

function getDefaultStorage(): KeyValueStorage | null {
  if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
    try {
      const candidate = globalThis.localStorage as unknown as
        | Partial<KeyValueStorage>
        | undefined;
      if (
        candidate &&
        typeof candidate.getItem === 'function' &&
        typeof candidate.setItem === 'function' &&
        typeof candidate.removeItem === 'function'
      ) {
        return candidate as KeyValueStorage;
      }
      return null;
    } catch {
      return null;
    }
  }
  return null;
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: string }).name;
  const code = (err as { code?: number }).code;
  return (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    code === 22 ||
    code === 1014
  );
}

/**
 * Local-first key-value project storage (used as fallback or in unit tests).
 * Keeps all project data, backups, and recovery snapshots strictly on the user's device.
 */
export class LocalProjectStorage implements ProjectStorageAdapter {
  private readonly storage: KeyValueStorage | null;

  constructor(storage?: KeyValueStorage | null) {
    this.storage = storage === undefined ? getDefaultStorage() : storage;
  }

  private safeSetItem(key: string, value: string): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(key, value);
    } catch (err) {
      if (isQuotaError(err)) {
        throw new ProjectStorageException(
          'QUOTA_EXCEEDED',
          'Browser local storage quota exceeded. Export or delete older projects to free space.'
        );
      }
      throw new ProjectStorageException(
        'FILESYSTEM_ERROR',
        err instanceof Error ? err.message : 'Failed to write local project.'
      );
    }
  }

  private readProjectIds(): string[] {
    if (!this.storage) return [];
    const raw = this.storage.getItem(INDEX_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((id): id is string => typeof id === 'string')
        : [];
    } catch {
      return [];
    }
  }

  private writeProjectIds(ids: readonly string[]): void {
    const unique = Array.from(new Set(ids));
    this.safeSetItem(INDEX_KEY, JSON.stringify(unique));
  }

  async saveProject(project: SublyProject): Promise<void> {
    if (!this.storage) return;
    const validated = SublyProjectSchema.parse(project);

    // Safe save: keep a backup of the previous saved version before overwriting.
    const existingRaw = this.storage.getItem(
      `${PROJECT_KEY_PREFIX}${validated.id}`
    );
    if (existingRaw) {
      this.safeSetItem(`${BACKUP_KEY_PREFIX}${validated.id}`, existingRaw);
    }

    this.safeSetItem(
      `${PROJECT_KEY_PREFIX}${validated.id}`,
      JSON.stringify(validated)
    );
    this.writeProjectIds([...this.readProjectIds(), validated.id]);
  }

  async loadProject(id: string): Promise<SublyProject | null> {
    if (!this.storage) return null;
    const raw = this.storage.getItem(`${PROJECT_KEY_PREFIX}${id}`);
    if (!raw) return null;

    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      throw new ProjectStorageException(
        'CORRUPTED_PROJECT',
        `Project "${id}" contains corrupted JSON.`
      );
    }
    return migrateAndValidateProject(json);
  }

  async listProjects(): Promise<ProjectSummary[]> {
    if (!this.storage) return [];
    const ids = this.readProjectIds();
    const summaries: ProjectSummary[] = [];

    for (const id of ids) {
      try {
        const project = await this.loadProject(id);
        if (project) {
          const hasRecovery = Boolean(
            this.storage.getItem(`${RECOVERY_KEY_PREFIX}${id}`)
          );
          summaries.push(summarizeProject(project, hasRecovery));
        }
      } catch {
        // Skip corrupted entries in listing; individual loadProject surfaces the error.
      }
    }

    return summaries.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async deleteProject(id: string): Promise<void> {
    if (!this.storage) return;
    this.storage.removeItem(`${PROJECT_KEY_PREFIX}${id}`);
    this.storage.removeItem(`${RECOVERY_KEY_PREFIX}${id}`);
    this.storage.removeItem(`${BACKUP_KEY_PREFIX}${id}`);
    this.writeProjectIds(this.readProjectIds().filter((item) => item !== id));
  }

  async saveRecoverySnapshot(project: SublyProject): Promise<void> {
    if (!this.storage) return;
    const validated = SublyProjectSchema.parse(project);
    this.safeSetItem(
      `${RECOVERY_KEY_PREFIX}${validated.id}`,
      JSON.stringify(validated)
    );
  }

  async loadRecoverySnapshot(id: string): Promise<SublyProject | null> {
    if (!this.storage) return null;
    const raw = this.storage.getItem(`${RECOVERY_KEY_PREFIX}${id}`);
    if (!raw) return null;
    try {
      return migrateAndValidateProject(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  async clearRecoverySnapshot(id: string): Promise<void> {
    if (!this.storage) return;
    this.storage.removeItem(`${RECOVERY_KEY_PREFIX}${id}`);
  }

  async loadBackup(id: string): Promise<SublyProject | null> {
    if (!this.storage) return null;
    const raw = this.storage.getItem(`${BACKUP_KEY_PREFIX}${id}`);
    if (!raw) return null;
    try {
      return migrateAndValidateProject(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  async restoreFromBackup(id: string): Promise<SublyProject | null> {
    const backup = await this.loadBackup(id);
    if (!backup) return null;
    await this.saveProject(backup);
    return backup;
  }
}

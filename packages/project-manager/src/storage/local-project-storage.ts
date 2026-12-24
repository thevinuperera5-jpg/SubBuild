import {
  type ProjectStorageAdapter,
  type SublyProject,
  SublyProjectSchema,
} from '../models/project.js';

export interface KeyValueStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

const PROJECT_KEY_PREFIX = 'subly:project:';
const RECOVERY_KEY_PREFIX = 'subly:recovery:';

function getDefaultStorage(): KeyValueStorage | null {
  if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
    try {
      const candidate = globalThis.localStorage as unknown as Partial<KeyValueStorage> | undefined;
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

/**
 * Local-first browser project storage.
 * Keeps all project data and recovery snapshots strictly on the user's device.
 */
export class LocalProjectStorage implements ProjectStorageAdapter {
  private readonly storage: KeyValueStorage | null;

  constructor(storage?: KeyValueStorage | null) {
    this.storage = storage === undefined ? getDefaultStorage() : storage;
  }

  async saveProject(project: SublyProject): Promise<void> {
    if (!this.storage) return;
    const validated = SublyProjectSchema.parse(project);
    this.storage.setItem(
      `${PROJECT_KEY_PREFIX}${validated.id}`,
      JSON.stringify(validated)
    );
  }

  async loadProject(id: string): Promise<SublyProject | null> {
    if (!this.storage) return null;
    const raw = this.storage.getItem(`${PROJECT_KEY_PREFIX}${id}`);
    if (!raw) return null;
    try {
      const parsed = SublyProjectSchema.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }

  async saveRecoverySnapshot(project: SublyProject): Promise<void> {
    if (!this.storage) return;
    const validated = SublyProjectSchema.parse(project);
    this.storage.setItem(
      `${RECOVERY_KEY_PREFIX}${validated.id}`,
      JSON.stringify(validated)
    );
  }

  async loadRecoverySnapshot(id: string): Promise<SublyProject | null> {
    if (!this.storage) return null;
    const raw = this.storage.getItem(`${RECOVERY_KEY_PREFIX}${id}`);
    if (!raw) return null;
    try {
      const parsed = SublyProjectSchema.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }

  async clearRecoverySnapshot(id: string): Promise<void> {
    if (!this.storage) return;
    this.storage.removeItem(`${RECOVERY_KEY_PREFIX}${id}`);
  }
}

import {
  type ProjectStorageAdapter,
  ProjectStorageException,
  type ProjectSummary,
  type SublyProject,
  SublyProjectSchema,
  migrateAndValidateProject,
  summarizeProject,
} from '../models/project.js';

export interface DesktopProjectFsBridge {
  saveProjectFile: (id: string, jsonContent: string) => Promise<void>;
  loadProjectFile: (id: string) => Promise<string | null>;
  listProjectFiles: () => Promise<Array<{ id: string; jsonContent: string; hasRecovery: boolean }>>;
  deleteProjectFile: (id: string) => Promise<void>;
  saveRecoveryFile: (id: string, jsonContent: string) => Promise<void>;
  loadRecoveryFile: (id: string) => Promise<string | null>;
  clearRecoveryFile: (id: string) => Promise<void>;
  loadBackupFile: (id: string) => Promise<string | null>;
}

/**
 * Desktop (Tauri 2) project storage backed by an app-managed local filesystem directory.
 */
export class DesktopProjectStorage implements ProjectStorageAdapter {
  private readonly bridge: DesktopProjectFsBridge;

  constructor(bridge: DesktopProjectFsBridge) {
    this.bridge = bridge;
  }

  async saveProject(project: SublyProject): Promise<void> {
    const validated = SublyProjectSchema.parse(project);
    try {
      await this.bridge.saveProjectFile(validated.id, JSON.stringify(validated, null, 2));
    } catch (err) {
      throw new ProjectStorageException(
        'FILESYSTEM_ERROR',
        err instanceof Error ? err.message : 'Failed to save project to disk.'
      );
    }
  }

  async loadProject(id: string): Promise<SublyProject | null> {
    let raw: string | null;
    try {
      raw = await this.bridge.loadProjectFile(id);
    } catch (err) {
      throw new ProjectStorageException(
        'FILESYSTEM_ERROR',
        err instanceof Error ? err.message : 'Failed to read project from disk.'
      );
    }
    if (!raw) return null;

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new ProjectStorageException(
        'CORRUPTED_PROJECT',
        `Project file "${id}" is corrupted or unreadable.`
      );
    }
    return migrateAndValidateProject(parsed);
  }

  async listProjects(): Promise<ProjectSummary[]> {
    let entries: Array<{ id: string; jsonContent: string; hasRecovery: boolean }>;
    try {
      entries = await this.bridge.listProjectFiles();
    } catch (err) {
      throw new ProjectStorageException(
        'FILESYSTEM_ERROR',
        err instanceof Error ? err.message : 'Failed to list local projects.'
      );
    }

    const summaries: ProjectSummary[] = [];
    for (const entry of entries) {
      try {
        const project = migrateAndValidateProject(JSON.parse(entry.jsonContent));
        summaries.push(summarizeProject(project, entry.hasRecovery));
      } catch {
        // Skip corrupted files in listing.
      }
    }
    return summaries.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async deleteProject(id: string): Promise<void> {
    try {
      await this.bridge.deleteProjectFile(id);
    } catch (err) {
      throw new ProjectStorageException(
        'FILESYSTEM_ERROR',
        err instanceof Error ? err.message : 'Failed to delete project from disk.'
      );
    }
  }

  async saveRecoverySnapshot(project: SublyProject): Promise<void> {
    const validated = SublyProjectSchema.parse(project);
    try {
      await this.bridge.saveRecoveryFile(validated.id, JSON.stringify(validated));
    } catch (err) {
      throw new ProjectStorageException(
        'FILESYSTEM_ERROR',
        err instanceof Error ? err.message : 'Failed to write recovery snapshot.'
      );
    }
  }

  async loadRecoverySnapshot(id: string): Promise<SublyProject | null> {
    try {
      const raw = await this.bridge.loadRecoveryFile(id);
      if (!raw) return null;
      return migrateAndValidateProject(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  async clearRecoverySnapshot(id: string): Promise<void> {
    try {
      await this.bridge.clearRecoveryFile(id);
    } catch {
      // ignore cleanup failures
    }
  }

  async loadBackup(id: string): Promise<SublyProject | null> {
    try {
      const raw = await this.bridge.loadBackupFile(id);
      if (!raw) return null;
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

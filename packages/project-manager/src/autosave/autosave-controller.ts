import type {
  ProjectStorageAdapter,
  SublyProject,
} from '../models/project.js';

export interface AutosaveControllerOptions {
  storage: ProjectStorageAdapter;
  debounceMs?: number;
  onSaved?: (savedAt: number) => void;
  onError?: (error: unknown) => void;
}

export class AutosaveController {
  private readonly storage: ProjectStorageAdapter;
  private readonly debounceMs: number;
  private readonly onSaved: ((savedAt: number) => void) | undefined;
  private readonly onError: ((error: unknown) => void) | undefined;
  private timerId: ReturnType<typeof setTimeout> | null = null;
  private pendingProject: SublyProject | null = null;

  constructor(options: AutosaveControllerOptions) {
    this.storage = options.storage;
    this.debounceMs = options.debounceMs ?? 800;
    this.onSaved = options.onSaved;
    this.onError = options.onError;
  }

  schedule(project: SublyProject): void {
    this.pendingProject = project;
    // Write recovery snapshot immediately so unexpected closure preserves edits.
    void this.storage.saveRecoverySnapshot(project).catch((err) => {
      this.onError?.(err);
    });

    if (this.timerId !== null) {
      clearTimeout(this.timerId);
    }

    this.timerId = setTimeout(() => {
      this.timerId = null;
      void this.flush();
    }, this.debounceMs);
  }

  async flush(): Promise<void> {
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
    const project = this.pendingProject;
    if (!project) return;
    this.pendingProject = null;

    try {
      await this.storage.saveProject(project);
      await this.storage.clearRecoverySnapshot(project.id);
      this.onSaved?.(Date.now());
    } catch (err) {
      this.onError?.(err);
    }
  }

  dispose(): void {
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
    this.pendingProject = null;
  }
}

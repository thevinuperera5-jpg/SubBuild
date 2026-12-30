import type { AiProviderConfig } from '@subly/shared';

export type CredentialStorageMode = 'session-only' | 'os-keychain';

export interface CredentialStorageAdapter {
  readonly storageMode: CredentialStorageMode;
  setApiKey(providerId: string, apiKey: string): Promise<void>;
  getApiKey(providerId: string): Promise<string | null>;
  hasApiKey(providerId: string): Promise<boolean>;
  getMaskedApiKey(providerId: string): Promise<string | null>;
  removeApiKey(providerId: string): Promise<void>;
  clearAllKeys(): Promise<void>;
  listConfiguredProviderIds(): Promise<string[]>;
}

export function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) {
    return '••••••••';
  }
  const prefix = trimmed.slice(0, 3);
  const suffix = trimmed.slice(-4);
  return `${prefix}••••••${suffix}`;
}

/**
 * Web session-only credential storage.
 * Keys live strictly in memory (and optionally sessionStorage for the active tab)
 * and are NEVER written to localStorage, project files, or analytics/logs.
 */
export class SessionCredentialStorage implements CredentialStorageAdapter {
  readonly storageMode = 'session-only' as const;
  private readonly memoryKeys = new Map<string, string>();
  private readonly storagePrefix = 'subly:session-cred:';

  private getSessionStorage(): Storage | null {
    if (typeof globalThis === 'undefined' || !('sessionStorage' in globalThis)) {
      return null;
    }
    try {
      const ss = globalThis.sessionStorage as Partial<Storage> | undefined;
      if (
        ss &&
        typeof ss.getItem === 'function' &&
        typeof ss.setItem === 'function' &&
        typeof ss.removeItem === 'function'
      ) {
        return ss as Storage;
      }
      return null;
    } catch {
      return null;
    }
  }

  async setApiKey(providerId: string, apiKey: string): Promise<void> {
    const trimmed = apiKey.trim();
    if (!trimmed) {
      throw new Error('API key cannot be empty.');
    }
    this.memoryKeys.set(providerId, trimmed);
    this.getSessionStorage()?.setItem(
      `${this.storagePrefix}${providerId}`,
      trimmed
    );
  }

  async getApiKey(providerId: string): Promise<string | null> {
    const mem = this.memoryKeys.get(providerId);
    if (mem) return mem;
    const ss = this.getSessionStorage()?.getItem(
      `${this.storagePrefix}${providerId}`
    );
    if (ss) {
      this.memoryKeys.set(providerId, ss);
      return ss;
    }
    return null;
  }

  async hasApiKey(providerId: string): Promise<boolean> {
    return (await this.getApiKey(providerId)) !== null;
  }

  async getMaskedApiKey(providerId: string): Promise<string | null> {
    const key = await this.getApiKey(providerId);
    return key ? maskApiKey(key) : null;
  }

  async removeApiKey(providerId: string): Promise<void> {
    this.memoryKeys.delete(providerId);
    this.getSessionStorage()?.removeItem(`${this.storagePrefix}${providerId}`);
  }

  async clearAllKeys(): Promise<void> {
    const ids = await this.listConfiguredProviderIds();
    this.memoryKeys.clear();
    const ss = this.getSessionStorage();
    if (ss) {
      for (const id of ids) {
        ss.removeItem(`${this.storagePrefix}${id}`);
      }
    }
  }

  async listConfiguredProviderIds(): Promise<string[]> {
    const ids = new Set<string>(this.memoryKeys.keys());
    const ss = this.getSessionStorage();
    if (ss && typeof ss.length === 'number' && typeof ss.key === 'function') {
      for (let i = 0; i < ss.length; i += 1) {
        const key = ss.key(i);
        if (key && key.startsWith(this.storagePrefix)) {
          ids.add(key.slice(this.storagePrefix.length));
        }
      }
    }
    return Array.from(ids);
  }
}

export interface DesktopKeychainBridge {
  storeApiCredential: (providerId: string, apiKey: string) => Promise<void>;
  getApiCredential: (providerId: string) => Promise<string | null>;
  deleteApiCredential: (providerId: string) => Promise<void>;
  clearAllApiCredentials: () => Promise<void>;
  listApiCredentialIds: () => Promise<string[]>;
}

/**
 * Desktop credential storage backed by Tauri 2 OS-protected credential store.
 */
export class DesktopKeychainCredentialStorage
  implements CredentialStorageAdapter
{
  readonly storageMode = 'os-keychain' as const;
  private readonly bridge: DesktopKeychainBridge;

  constructor(bridge: DesktopKeychainBridge) {
    this.bridge = bridge;
  }

  async setApiKey(providerId: string, apiKey: string): Promise<void> {
    const trimmed = apiKey.trim();
    if (!trimmed) {
      throw new Error('API key cannot be empty.');
    }
    await this.bridge.storeApiCredential(providerId, trimmed);
  }

  async getApiKey(providerId: string): Promise<string | null> {
    return this.bridge.getApiCredential(providerId);
  }

  async hasApiKey(providerId: string): Promise<boolean> {
    return (await this.bridge.getApiCredential(providerId)) !== null;
  }

  async getMaskedApiKey(providerId: string): Promise<string | null> {
    const key = await this.getApiKey(providerId);
    return key ? maskApiKey(key) : null;
  }

  async removeApiKey(providerId: string): Promise<void> {
    await this.bridge.deleteApiCredential(providerId);
  }

  async clearAllKeys(): Promise<void> {
    await this.bridge.clearAllApiCredentials();
  }

  async listConfiguredProviderIds(): Promise<string[]> {
    return this.bridge.listApiCredentialIds();
  }
}

export interface ProviderConnectionResult {
  ok: boolean;
  message: string;
  latencyMs?: number;
}

export type ProviderConnectionProbe = (
  config: AiProviderConfig,
  apiKey: string | null
) => Promise<ProviderConnectionResult>;

export async function testProviderConnection(
  config: AiProviderConfig,
  apiKey: string | null,
  probe?: ProviderConnectionProbe
): Promise<ProviderConnectionResult> {
  if (!config.enabled) {
    return {
      ok: false,
      message: `${config.displayName} is currently disabled.`,
    };
  }
  if (!config.endpointUrl) {
    return {
      ok: false,
      message: 'API endpoint URL is required before testing connection.',
    };
  }
  if (config.providerId !== 'custom-proxy' && !apiKey) {
    return {
      ok: false,
      message: 'Add an API key before testing this provider connection.',
    };
  }

  const startedAt = Date.now();
  if (probe) {
    return probe(config, apiKey);
  }

  try {
    const target =
      config.providerId === 'custom-proxy'
        ? `${config.endpointUrl.replace(/\/+$/, '')}/health`
        : `${config.endpointUrl.replace(/\/+$/, '')}/models`;

    const response = await fetch(target, {
      method: 'GET',
      headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
    });

    const latencyMs = Date.now() - startedAt;
    if (response.ok) {
      return {
        ok: true,
        message: `Connected to ${config.displayName} (${latencyMs} ms).`,
        latencyMs,
      };
    }
    return {
      ok: false,
      message: `${config.displayName} responded with HTTP ${response.status}.`,
      latencyMs,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `Connection failed: ${err.message}`
          : 'Unable to reach provider endpoint.',
    };
  }
}

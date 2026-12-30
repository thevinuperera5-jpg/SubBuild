import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SUBLY_SETTINGS } from '@subly/shared';
import {
  DesktopKeychainCredentialStorage,
  SessionCredentialStorage,
  maskApiKey,
  testProviderConnection,
} from '../index.js';

describe('@subly/ai-engine credential security and provider testing', () => {
  it('masks API keys safely without exposing full secrets', () => {
    expect(maskApiKey('sk-proj-1234567890abcd')).toBe('sk-••••••abcd');
    expect(maskApiKey('short')).toBe('••••••••');
    expect(maskApiKey('')).toBe('');
  });

  it('stores, masks, removes, and clears keys in SessionCredentialStorage', async () => {
    const store = new SessionCredentialStorage();
    await store.setApiKey('openai-whisper', 'sk-test-secret-9988');

    expect(await store.hasApiKey('openai-whisper')).toBe(true);
    expect(await store.getMaskedApiKey('openai-whisper')).toBe('sk-••••••9988');
    expect(await store.listConfiguredProviderIds()).toEqual(['openai-whisper']);

    await store.removeApiKey('openai-whisper');
    expect(await store.hasApiKey('openai-whisper')).toBe(false);

    await store.setApiKey('openai-gpt', 'sk-test-1111');
    await store.clearAllKeys();
    expect(await store.listConfiguredProviderIds()).toEqual([]);
  });

  it('delegates desktop credentials to OS keychain bridge', async () => {
    const map = new Map<string, string>();
    const desktopCreds = new DesktopKeychainCredentialStorage({
      storeApiCredential: async (id, key) => {
        map.set(id, key);
      },
      getApiCredential: async (id) => map.get(id) ?? null,
      deleteApiCredential: async (id) => {
        map.delete(id);
      },
      clearAllApiCredentials: async () => map.clear(),
      listApiCredentialIds: async () => Array.from(map.keys()),
    });

    await desktopCreds.setApiKey('deepgram-nova', 'dg-key-12345678');
    expect(await desktopCreds.getMaskedApiKey('deepgram-nova')).toBe(
      'dg-••••••5678'
    );
    await desktopCreds.clearAllKeys();
    expect(await desktopCreds.hasApiKey('deepgram-nova')).toBe(false);
  });

  it('tests provider connections using mocked probe without real keys', async () => {
    const provider = DEFAULT_SUBLY_SETTINGS.aiProviders.providers['openai-whisper']!;
    const missingKey = await testProviderConnection(provider, null);
    expect(missingKey.ok).toBe(false);

    const mockedProbe = vi.fn(async () => ({
      ok: true,
      message: 'Mocked connection OK',
      latencyMs: 42,
    }));
    const okRes = await testProviderConnection(
      provider,
      'sk-mock-00001234',
      mockedProbe
    );
    expect(okRes.ok).toBe(true);
    expect(mockedProbe).toHaveBeenCalledTimes(1);
  });
});

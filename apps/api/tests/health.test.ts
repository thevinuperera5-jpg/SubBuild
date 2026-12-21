import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app/build-app.js';

describe('@subly/api health endpoint', () => {
  it('returns ok status and privacy policy marker', async () => {
    const app = buildApp();
    const response = await app.inject({
      method: 'GET',
      url: '/health',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: 'ok',
      service: 'subly-api',
      privacyPolicy: 'no-video-upload-no-user-db',
    });
    await app.close();
  });
});

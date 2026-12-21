import { buildApp } from './app/build-app.js';
import { loadApiConfig } from './config/env.js';

async function start(): Promise<void> {
  const config = loadApiConfig();
  const app = buildApp();
  await app.listen({ port: config.port, host: config.host });
}

start().catch((err) => {
  console.error('Failed to start Subly API server:', err);
  process.exit(1);
});

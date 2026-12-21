import Fastify, { type FastifyInstance } from 'fastify';
import { registerHealthRoutes } from '../routes/health.js';

export function buildApp(): FastifyInstance {
  const app = Fastify({
    logger: false,
  });

  app.register(registerHealthRoutes);

  return app;
}

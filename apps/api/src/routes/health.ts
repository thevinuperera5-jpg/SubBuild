import type { FastifyInstance } from 'fastify';

/**
 * Health check route.
 * Note: Subly API only brokers extracted-audio transcription and subtitle-text
 * translation; it never accepts original video files or stores user projects.
 */
export async function registerHealthRoutes(app: FastifyInstance): Promise<void> {
  app.get('/health', async () => ({
    status: 'ok',
    service: 'subly-api',
    privacyPolicy: 'no-video-upload-no-user-db',
  }));
}

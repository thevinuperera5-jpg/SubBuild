import { z } from 'zod';

export const ApiConfigSchema = z.object({
  port: z.coerce.number().int().positive().default(3001),
  host: z.string().min(1).default('127.0.0.1'),
});

export type ApiConfig = z.infer<typeof ApiConfigSchema>;

export function loadApiConfig(env: NodeJS.ProcessEnv = process.env): ApiConfig {
  return ApiConfigSchema.parse({
    port: env.PORT,
    host: env.HOST,
  });
}

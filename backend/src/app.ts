import Fastify from 'fastify';
import multipart from '@fastify/multipart';
import { loggerConfig } from './lib/logger.js';
import { registerSecurity } from './plugins/security.js';
import { registerAuth } from './plugins/auth.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { certificateRoutes } from './modules/certificate/certificate.routes.js';
import { salesRoutes } from './modules/sales/sales.routes.js';

export async function buildApp() {
  const app = Fastify({
    logger: loggerConfig,
    bodyLimit: 1_048_576, // 1MB default
  });

  // Plugins
  await registerSecurity(app);
  await registerAuth(app);
  await app.register(multipart, {
    limits: {
      fileSize: 5_242_880, // 5MB for certificate uploads
    },
  });

  // Health check
  app.get('/health', async () => ({ status: 'ok', timestamp: new Date().toISOString() }));

  // Routes
  await app.register(authRoutes, { prefix: '/auth' });
  await app.register(certificateRoutes, { prefix: '/certificates' });
  await app.register(salesRoutes, { prefix: '/sales' });

  return app;
}

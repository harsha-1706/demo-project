import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { createErrorHandler } from './middleware/error.middleware.js';
import { notFoundHandler } from './middleware/not-found.middleware.js';
import { createHealthRouter } from './routes/health.routes.js';

/**
 * Builds and configures the Express application instance without binding a port.
 *
 * @param {{ nodeEnv: string, corsOrigins: string[] }} config
 */
export function createApp(config) {
  const app = express();

  app.disable('x-powered-by');

  app.use(helmet());
  app.use(
    cors({
      origin: config.corsOrigins,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  if (config.nodeEnv !== 'test') {
    app.use((req, res, next) => {
      const startedAt = Date.now();
      res.on('finish', () => {
        const durationMs = Date.now() - startedAt;
        console.info(`${req.method} ${req.originalUrl} ${res.statusCode} ${durationMs}ms`);
      });
      next();
    });
  }

  app.use('/api/v1/health', createHealthRouter(config));

  app.use(notFoundHandler);
  app.use(createErrorHandler({ nodeEnv: config.nodeEnv }));

  return app;
}

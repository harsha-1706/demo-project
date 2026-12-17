import { Router } from 'express';
import { createHealthController } from '../controllers/health.controller.js';

/**
 * Builds the /api/v1/health router.
 *
 * @param {{ nodeEnv: string }} config
 */
export function createHealthRouter(config) {
  const router = Router();
  const getHealth = createHealthController(config);

  router.get('/', getHealth);

  return router;
}

import { Router } from 'express';
import { createHealthController } from '../controllers/health.controller.js';

/**
 * Builds the /api/v1/health router.
 *
 * @param {{ nodeEnv: string }} config
 * @param {{ supabaseClient?: import('@supabase/supabase-js').SupabaseClient | null }} [dependencies]
 */
export function createHealthRouter(config, dependencies = {}) {
  const router = Router();
  const { getHealth, getDatabaseHealth } = createHealthController(config, dependencies);

  router.get('/', getHealth);
  router.get('/database', getDatabaseHealth);

  return router;
}

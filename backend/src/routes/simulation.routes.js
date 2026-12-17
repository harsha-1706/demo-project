import { Router } from 'express';
import { createSimulationController } from '../controllers/simulation.controller.js';

/**
 * Builds the /api/v1/simulation router.
 *
 * @param {{ supabaseClient?: import('@supabase/supabase-js').SupabaseClient | null }} [dependencies]
 */
export function createSimulationRouter(dependencies = {}) {
  const router = Router();
  const { getScenarios, postGenerate } = createSimulationController(dependencies);

  router.get('/scenarios', getScenarios);
  router.post('/generate', postGenerate);

  return router;
}

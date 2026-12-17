import { Router } from 'express';
import { createForecastController } from '../controllers/forecast.controller.js';

/**
 * Builds the /api/v1/forecasts router.
 * Static paths (/compare, /junctions/:id) are registered before /:id.
 *
 * @param {{ supabaseClient?: import('@supabase/supabase-js').SupabaseClient | null }} [dependencies]
 */
export function createForecastRouter(dependencies = {}) {
  const router = Router();
  const controller = createForecastController(dependencies);

  router.post('/generate', controller.postGenerate);
  router.get('/', controller.getForecasts);
  router.get('/compare', controller.getComparison);
  router.get('/junctions/:id', controller.getJunctionForecasts);
  router.get('/:id', controller.getForecast);

  return router;
}

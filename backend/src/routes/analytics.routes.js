import { Router } from 'express';
import { createAnalyticsController } from '../controllers/analytics.controller.js';

/**
 * Builds the /api/v1/analytics router.
 *
 * @param {{ supabaseClient?: import('@supabase/supabase-js').SupabaseClient | null }} [dependencies]
 */
export function createAnalyticsRouter(dependencies = {}) {
  const router = Router();
  const controller = createAnalyticsController(dependencies);

  router.get('/overview', controller.overview);
  router.get('/junctions/:id', controller.junctionDetail);
  router.get('/traffic-trends', controller.trafficTrends);
  router.get('/vehicle-distribution', controller.vehicleDistribution);
  router.get('/congestion', controller.congestion);
  router.get('/turning-movements', controller.turningMovements);

  return router;
}

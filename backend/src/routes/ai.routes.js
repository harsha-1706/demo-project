import { Router } from 'express';
import { createAiController } from '../controllers/ai.controller.js';

/**
 * Builds the /api/v1/ai router.
 *
 * @param {{ supabaseClient?: import('@supabase/supabase-js').SupabaseClient | null }} [dependencies]
 */
export function createAiRouter(dependencies = {}) {
  const router = Router();
  const controller = createAiController(dependencies);

  router.post('/predict', controller.postPredict);
  router.get('/predictions', controller.getPredictions);
  router.get('/predictions/:junctionId', controller.getJunctionPredictions);
  router.get('/model/evaluation', controller.getModelEvaluation);
  router.post('/explain', controller.postExplain);

  return router;
}

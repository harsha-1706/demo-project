import { Router } from 'express';
import { createJunctionController } from '../controllers/junction.controller.js';

/**
 * Builds the /api/v1/junctions router.
 *
 * @param {{ supabaseClient?: import('@supabase/supabase-js').SupabaseClient | null }} [dependencies]
 */
export function createJunctionRouter(dependencies = {}) {
  const router = Router();
  const { getJunctions, getJunction } = createJunctionController(dependencies);

  router.get('/', getJunctions);
  router.get('/:id', getJunction);

  return router;
}

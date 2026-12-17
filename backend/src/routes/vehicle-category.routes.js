import { Router } from 'express';
import { createVehicleCategoryController } from '../controllers/vehicle-category.controller.js';

/**
 * Builds the /api/v1/vehicle-categories router.
 *
 * @param {{ supabaseClient?: import('@supabase/supabase-js').SupabaseClient | null }} [dependencies]
 */
export function createVehicleCategoryRouter(dependencies = {}) {
  const router = Router();
  const { getVehicleCategories } = createVehicleCategoryController(dependencies);

  router.get('/', getVehicleCategories);

  return router;
}

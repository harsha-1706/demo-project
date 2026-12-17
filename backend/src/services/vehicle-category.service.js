import { findAllVehicleCategories } from '../repositories/vehicle-category.repository.js';
import { createAppError } from '../utils/errors.js';

function mapVehicleCategory(row) {
  if (!row || typeof row.code !== 'string' || typeof row.name !== 'string') {
    throw createAppError(500, 'INVALID_DATA_SHAPE', 'Received invalid vehicle category record.');
  }

  return {
    id: row.id ?? null,
    code: row.code,
    name: row.name,
    pcuFactor: Number(row.pcu_factor),
    displayOrder: Number(row.display_order),
    description: row.description ?? null,
  };
}

/**
 * Returns formatted public vehicle category records ordered by displayOrder.
 *
 * @param {import('@supabase/supabase-js').SupabaseClient | null} supabaseClient
 */
export async function listVehicleCategories(supabaseClient) {
  const rows = await findAllVehicleCategories(supabaseClient);
  return rows.map(mapVehicleCategory);
}

import { executeSupabaseRead } from '../utils/errors.js';

const VEHICLE_CATEGORY_COLUMNS = 'id, code, name, pcu_factor, display_order, description';

/**
 * Retrieves all vehicle categories ordered by display_order ascending.
 *
 * @param {import('@supabase/supabase-js').SupabaseClient | null} supabaseClient
 */
export async function findAllVehicleCategories(supabaseClient) {
  const data = await executeSupabaseRead(supabaseClient, (client) =>
    client
      .from('vehicle_categories')
      .select(VEHICLE_CATEGORY_COLUMNS)
      .order('display_order', { ascending: true }),
  );

  return Array.isArray(data) ? data : [];
}

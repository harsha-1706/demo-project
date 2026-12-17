import { executeSupabaseRead } from '../utils/errors.js';

const JUNCTION_COLUMNS =
  'id, code, name, corridor, city, latitude, longitude, junction_type, lane_count, hourly_capacity_pcu, is_active';

/**
 * Retrieves all active junctions ordered by name ascending.
 *
 * @param {import('@supabase/supabase-js').SupabaseClient | null} supabaseClient
 */
export async function findActiveJunctions(supabaseClient) {
  const data = await executeSupabaseRead(supabaseClient, (client) =>
    client
      .from('junctions')
      .select(JUNCTION_COLUMNS)
      .eq('is_active', true)
      .order('name', { ascending: true }),
  );

  return Array.isArray(data) ? data : [];
}

/**
 * Retrieves a single active junction by UUID, or null when none matches.
 *
 * @param {import('@supabase/supabase-js').SupabaseClient | null} supabaseClient
 * @param {string} junctionId
 */
export async function findActiveJunctionById(supabaseClient, junctionId) {
  const data = await executeSupabaseRead(supabaseClient, (client) =>
    client
      .from('junctions')
      .select(JUNCTION_COLUMNS)
      .eq('id', junctionId)
      .eq('is_active', true)
      .maybeSingle(),
  );

  return data ?? null;
}

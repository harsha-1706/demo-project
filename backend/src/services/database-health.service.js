import { executeSupabaseRead } from '../utils/errors.js';

const EXPECTED_CATEGORY_CODES = [
  'car',
  'two_wheeler',
  'three_wheeler',
  'bus',
  'lcv',
  'truck',
  'bicycle',
];

/**
 * Executes a read-only connectivity and reference-data check against
 * public.vehicle_categories via the server-side Supabase client.
 *
 * @param {import('@supabase/supabase-js').SupabaseClient | null} supabaseClient
 */
export async function checkDatabaseHealth(supabaseClient) {
  const data = await executeSupabaseRead(
    supabaseClient,
    (client) =>
      client
        .from('vehicle_categories')
        .select('code, name, pcu_factor, display_order')
        .order('display_order', { ascending: true }),
    'Database connectivity check failed.',
  );

  const categories = Array.isArray(data) ? data : [];
  const returnedCodes = categories.map((row) => row.code);
  const expectedCategoriesVerified =
    categories.length === EXPECTED_CATEGORY_CODES.length &&
    EXPECTED_CATEGORY_CODES.every((code) => returnedCodes.includes(code));

  return {
    connected: true,
    status: 'connected',
    verifiedTable: 'vehicle_categories',
    vehicleCategoryCount: categories.length,
    expectedCategoriesVerified,
    vehicleCategories: categories,
  };
}

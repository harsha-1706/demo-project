const EXPECTED_CATEGORY_CODES = [
  'car',
  'two_wheeler',
  'three_wheeler',
  'bus',
  'lcv',
  'truck',
  'bicycle',
];

function createDatabaseServiceError(code, message) {
  const err = new Error(message);
  err.statusCode = 503;
  err.code = code;
  return err;
}

/**
 * Executes a read-only connectivity and reference-data check against
 * public.vehicle_categories via the server-side Supabase client.
 *
 * @param {import('@supabase/supabase-js').SupabaseClient | null} supabaseClient
 */
export async function checkDatabaseHealth(supabaseClient) {
  if (!supabaseClient) {
    throw createDatabaseServiceError(
      'DATABASE_NOT_CONFIGURED',
      'Database client is not configured.',
    );
  }

  let result;
  try {
    result = await supabaseClient
      .from('vehicle_categories')
      .select('code, name, pcu_factor, display_order')
      .order('display_order', { ascending: true });
  } catch {
    throw createDatabaseServiceError(
      'DATABASE_UNREACHABLE',
      'Database connectivity check failed.',
    );
  }

  if (!result || result.error) {
    throw createDatabaseServiceError(
      'DATABASE_UNREACHABLE',
      'Database connectivity check failed.',
    );
  }

  const categories = Array.isArray(result.data) ? result.data : [];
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

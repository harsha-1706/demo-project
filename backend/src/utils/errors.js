/**
 * Creates a standardized application error with HTTP statusCode and machine code.
 *
 * @param {number} statusCode
 * @param {string} code
 * @param {string} message
 */
export function createAppError(statusCode, code, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

/**
 * Executes a Supabase query function while guarding missing clients and
 * sanitizing internal Supabase/network errors before they reach API callers.
 *
 * @template T
 * @param {import('@supabase/supabase-js').SupabaseClient | null} supabaseClient
 * @param {(client: import('@supabase/supabase-js').SupabaseClient) => Promise<{ data: T, error: unknown }>} runQuery
 * @param {string} [failureMessage]
 * @returns {Promise<T>}
 */
export async function executeSupabaseRead(
  supabaseClient,
  runQuery,
  failureMessage = 'Database query failed.',
) {
  if (!supabaseClient) {
    throw createAppError(503, 'DATABASE_NOT_CONFIGURED', 'Database client is not configured.');
  }

  let result;
  try {
    result = await runQuery(supabaseClient);
  } catch {
    throw createAppError(503, 'DATABASE_UNREACHABLE', failureMessage);
  }

  if (!result || result.error) {
    throw createAppError(503, 'DATABASE_UNREACHABLE', failureMessage);
  }

  return result.data;
}

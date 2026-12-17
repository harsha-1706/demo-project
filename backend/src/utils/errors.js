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
 * Executes a Supabase query/RPC function while guarding missing clients and
 * sanitizing internal Supabase/network errors before they reach API callers.
 *
 * @template T
 * @param {import('@supabase/supabase-js').SupabaseClient | null} supabaseClient
 * @param {(client: import('@supabase/supabase-js').SupabaseClient) => Promise<{ data: T, error: { code?: string } | null }>} runQuery
 * @param {string} [failureMessage]
 * @param {{ conflictMessage?: string }} [options]
 * @returns {Promise<T>}
 */
export async function executeSupabaseRead(
  supabaseClient,
  runQuery,
  failureMessage = 'Database query failed.',
  options = {},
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
    if (result?.error?.code === '23505') {
      throw createAppError(
        409,
        'DUPLICATE_RECORD',
        options.conflictMessage || 'A record with the same unique key already exists.',
      );
    }
    throw createAppError(503, 'DATABASE_UNREACHABLE', failureMessage);
  }

  return result.data;
}

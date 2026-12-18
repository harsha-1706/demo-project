import { createClient } from '@supabase/supabase-js';

/**
 * Creates a server-side Supabase client configured with the service-role key.
 * Does not perform network I/O on construction; throws if required config is absent.
 *
 * @param {{ supabaseUrl?: string | null, supabaseServiceRoleKey?: string | null }} config
 */
export function createSupabaseAdminClient(config) {
  const supabaseUrl = config?.supabaseUrl ? String(config.supabaseUrl).trim() : '';
  const supabaseServiceRoleKey = config?.supabaseServiceRoleKey
    ? String(config.supabaseServiceRoleKey).trim()
    : '';

  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error(
      'Supabase client requires both SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to be configured.',
    );
  }

  return createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}

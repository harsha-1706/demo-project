import { loadEnv } from '../src/config/env.js';
import { createSupabaseAdminClient } from '../src/config/supabase.js';
import { createApp } from '../src/app.js';

const config = loadEnv(process.env, { requireSupabase: false });
const supabaseClient = config.supabaseConfigured
  ? createSupabaseAdminClient(config)
  : null;

const app = createApp(config, { supabaseClient });

export default app;

import { loadDotenvFile, loadEnv } from './../config/env.js';
import { createSupabaseAdminClient } from './../config/supabase.js';
import { initializeDemoNetworkAndScenario } from './../services/simulation.service.js';

async function main() {
  loadDotenvFile();
  const config = loadEnv(process.env, { requireSupabase: true });
  const supabaseClient = createSupabaseAdminClient(config);

  const summary = await initializeDemoNetworkAndScenario(supabaseClient);
  console.info(
    `[trafficpulse-demo-init] Initialized ${summary.junctionCount} demo junctions and scenario "${summary.scenario.code}" (${summary.scenario.id}).`,
  );
}

main().catch((err) => {
  console.error(`[trafficpulse-demo-init] Failed: ${err.message}`);
  process.exit(1);
});

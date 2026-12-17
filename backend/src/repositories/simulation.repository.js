import { executeSupabaseRead } from '../utils/errors.js';

const SCENARIO_COLUMNS =
  'id, code, name, description, scenario_type, interval_minutes, window_start, window_end, parameters, is_default, is_active';

const JUNCTION_COLUMNS =
  'id, code, name, corridor, city, latitude, longitude, junction_type, lane_count, hourly_capacity_pcu, is_active';

/**
 * Idempotently upserts the demo junction network keyed by unique junction code.
 *
 * @param {import('@supabase/supabase-js').SupabaseClient | null} supabaseClient
 * @param {Array<Record<string, unknown>>} demoJunctions
 */
export async function upsertDemoJunctions(supabaseClient, demoJunctions) {
  const dbRows = demoJunctions.map(({ demandProfile: _profile, ...columns }) => columns);
  const data = await executeSupabaseRead(
    supabaseClient,
    (client) =>
      client
        .from('junctions')
        .upsert(dbRows, { onConflict: 'code' })
        .select(JUNCTION_COLUMNS)
        .order('name', { ascending: true }),
    'Failed to initialize demo junctions.',
  );

  return Array.isArray(data) ? data : [];
}

/**
 * Lists all active simulation scenarios ordered with default scenario first.
 *
 * @param {import('@supabase/supabase-js').SupabaseClient | null} supabaseClient
 */
export async function findActiveScenarios(supabaseClient) {
  const data = await executeSupabaseRead(supabaseClient, (client) =>
    client
      .from('simulation_scenarios')
      .select(SCENARIO_COLUMNS)
      .eq('is_active', true)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: true }),
  );

  return Array.isArray(data) ? data : [];
}

/**
 * Finds an active simulation scenario by UUID.
 */
export async function findScenarioById(supabaseClient, scenarioId) {
  const data = await executeSupabaseRead(supabaseClient, (client) =>
    client
      .from('simulation_scenarios')
      .select(SCENARIO_COLUMNS)
      .eq('id', scenarioId)
      .eq('is_active', true)
      .maybeSingle(),
  );

  return data ?? null;
}

/**
 * Finds an active simulation scenario by code.
 */
export async function findScenarioByCode(supabaseClient, scenarioCode) {
  const data = await executeSupabaseRead(supabaseClient, (client) =>
    client
      .from('simulation_scenarios')
      .select(SCENARIO_COLUMNS)
      .eq('code', scenarioCode)
      .eq('is_active', true)
      .maybeSingle(),
  );

  return data ?? null;
}

/**
 * Finds the active default simulation scenario.
 */
export async function findDefaultScenario(supabaseClient) {
  const data = await executeSupabaseRead(supabaseClient, (client) =>
    client
      .from('simulation_scenarios')
      .select(SCENARIO_COLUMNS)
      .eq('is_default', true)
      .eq('is_active', true)
      .maybeSingle(),
  );

  return data ?? null;
}

/**
 * Idempotently ensures the default simulation scenario exists without violating
 * the single-default partial unique index.
 */
export async function ensureDefaultScenario(supabaseClient, scenarioRecord) {
  const existingByCode = await findScenarioByCode(supabaseClient, scenarioRecord.code);
  if (existingByCode) {
    return existingByCode;
  }

  const existingDefault = await findDefaultScenario(supabaseClient);
  const recordToInsert = existingDefault
    ? { ...scenarioRecord, is_default: false }
    : scenarioRecord;

  const data = await executeSupabaseRead(
    supabaseClient,
    (client) =>
      client
        .from('simulation_scenarios')
        .upsert(recordToInsert, { onConflict: 'code' })
        .select(SCENARIO_COLUMNS)
        .single(),
    'Failed to initialize simulation scenario.',
  );

  return data;
}

/**
 * Finds active junctions matching the provided UUID list.
 */
export async function findActiveJunctionsByIds(supabaseClient, junctionIds) {
  const data = await executeSupabaseRead(supabaseClient, (client) =>
    client
      .from('junctions')
      .select(JUNCTION_COLUMNS)
      .in('id', junctionIds)
      .eq('is_active', true)
      .order('name', { ascending: true }),
  );

  return Array.isArray(data) ? data : [];
}

/**
 * Atomically inserts a batch of simulated observations, category counts, and
 * turning movements inside a single PostgreSQL transaction via RPC.
 */
export async function insertSimulatedObservationsBatch(supabaseClient, observations) {
  return executeSupabaseRead(
    supabaseClient,
    (client) =>
      client.rpc('insert_simulated_observations_batch', {
        p_observations: observations,
      }),
    'Failed to persist simulated observations.',
    {
      conflictMessage:
        'One or more generated observation intervals already exist for the selected scenario and junctions.',
    },
  );
}

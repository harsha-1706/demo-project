import { executeSupabaseRead } from '../utils/errors.js';

/**
 * Calls read-only PostgreSQL RPC for overall dataset analytics.
 */
export async function fetchOverviewAnalytics(supabaseClient, { start, end, scenarioId }) {
  return executeSupabaseRead(
    supabaseClient,
    (client) =>
      client.rpc('get_analytics_overview', {
        p_start: start,
        p_end: end,
        p_scenario_id: scenarioId,
      }),
    'Failed to aggregate overview analytics.',
  );
}

/**
 * Calls read-only PostgreSQL RPC for single-junction analytics.
 */
export async function fetchJunctionAnalytics(
  supabaseClient,
  { junctionId, start, end, scenarioId },
) {
  return executeSupabaseRead(
    supabaseClient,
    (client) =>
      client.rpc('get_analytics_junction_detail', {
        p_junction_id: junctionId,
        p_start: start,
        p_end: end,
        p_scenario_id: scenarioId,
      }),
    'Failed to aggregate junction analytics.',
  );
}

/**
 * Calls read-only PostgreSQL RPC for time-bucketed traffic trends.
 */
export async function fetchTrafficTrends(
  supabaseClient,
  { start, end, junctionId, scenarioId, intervalMinutes, limit },
) {
  return executeSupabaseRead(
    supabaseClient,
    (client) =>
      client.rpc('get_analytics_traffic_trends', {
        p_start: start,
        p_end: end,
        p_junction_id: junctionId,
        p_scenario_id: scenarioId,
        p_interval_minutes: intervalMinutes,
        p_limit: limit,
      }),
    'Failed to aggregate traffic trends.',
  );
}

/**
 * Calls read-only PostgreSQL RPC for vehicle category distribution.
 */
export async function fetchVehicleDistribution(
  supabaseClient,
  { start, end, junctionId, scenarioId },
) {
  return executeSupabaseRead(
    supabaseClient,
    (client) =>
      client.rpc('get_analytics_vehicle_distribution', {
        p_start: start,
        p_end: end,
        p_junction_id: junctionId,
        p_scenario_id: scenarioId,
      }),
    'Failed to aggregate vehicle distribution.',
  );
}

/**
 * Calls read-only PostgreSQL RPC for congestion summary and time-series.
 */
export async function fetchCongestionAnalytics(
  supabaseClient,
  { start, end, junctionId, scenarioId, intervalMinutes },
) {
  return executeSupabaseRead(
    supabaseClient,
    (client) =>
      client.rpc('get_analytics_congestion', {
        p_start: start,
        p_end: end,
        p_junction_id: junctionId,
        p_scenario_id: scenarioId,
        p_interval_minutes: intervalMinutes,
      }),
    'Failed to aggregate congestion analytics.',
  );
}

/**
 * Calls read-only PostgreSQL RPC for turning movement totals and junction breakdown.
 */
export async function fetchTurningMovementsAnalytics(
  supabaseClient,
  { start, end, junctionId, scenarioId },
) {
  return executeSupabaseRead(
    supabaseClient,
    (client) =>
      client.rpc('get_analytics_turning_movements', {
        p_start: start,
        p_end: end,
        p_junction_id: junctionId,
        p_scenario_id: scenarioId,
      }),
    'Failed to aggregate turning movement analytics.',
  );
}

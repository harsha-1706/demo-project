import { executeSupabaseRead } from '../utils/errors.js';

const FORECAST_SELECT_COLUMNS =
  'id, junction_id, scenario_id, vehicle_category_id, target_interval_start, target_interval_end, horizon_minutes, predicted_vehicle_count, predicted_pcu, predicted_congestion_index, predicted_congestion_level, confidence_lower, confidence_upper, confidence_score, model_name, model_version, forecast_generated_at, is_predicted, is_simulated_basis, junctions(id, code, name, corridor, junction_type), vehicle_categories(id, code, name, display_order)';

/**
 * Retrieves recent historical simulated observations strictly prior to beforeTimestamp
 * for a specific junction, including per-category breakdowns.
 */
export async function findHistoricalObservationsForJunction(
  supabaseClient,
  { junctionId, scenarioId, beforeTimestamp, limit = 192 },
) {
  const data = await executeSupabaseRead(supabaseClient, (client) =>
    client
      .from('traffic_observations')
      .select(
        'id, junction_id, scenario_id, interval_start, interval_end, interval_minutes, total_vehicles, total_pcu, congestion_index, congestion_level, observation_vehicle_counts(vehicle_category_id, vehicle_count, pcu_equivalent)',
      )
      .eq('junction_id', junctionId)
      .eq('scenario_id', scenarioId)
      .eq('is_simulated', true)
      .lte('interval_end', beforeTimestamp)
      .order('interval_start', { ascending: false })
      .limit(limit),
  );

  return Array.isArray(data) ? data : [];
}

/**
 * Atomically inserts a batch of aggregate and category-level forecasts via RPC.
 */
export async function insertForecastsBatch(supabaseClient, forecastRows) {
  return executeSupabaseRead(
    supabaseClient,
    (client) =>
      client.rpc('insert_forecasts_batch', {
        p_forecasts: forecastRows,
      }),
    'Failed to persist forecast records.',
    {
      conflictMessage:
        'Forecast records for this model, generation timestamp, and target interval window already exist.',
    },
  );
}

/**
 * Queries aggregate forecast records (vehicle_category_id IS NULL) with optional filters.
 */
export async function findAggregateForecasts(
  supabaseClient,
  { junctionId, scenarioId, start, end, horizonMinutes, modelName = null, limit = 200 },
) {
  const data = await executeSupabaseRead(supabaseClient, (client) => {
    let query = client
      .from('traffic_forecasts')
      .select(FORECAST_SELECT_COLUMNS)
      .is('vehicle_category_id', null)
      .eq('is_predicted', true);

    if (junctionId) query = query.eq('junction_id', junctionId);
    if (scenarioId) query = query.eq('scenario_id', scenarioId);
    if (start) query = query.gte('target_interval_start', start);
    if (end) query = query.lte('target_interval_end', end);
    if (horizonMinutes) query = query.eq('horizon_minutes', horizonMinutes);
    if (modelName) query = query.eq('model_name', modelName);

    return query
      .order('target_interval_start', { ascending: true })
      .order('forecast_generated_at', { ascending: false })
      .limit(limit);
  });

  return Array.isArray(data) ? data : [];
}

/**
 * Queries category-level forecast rows matching a set of forecast interval keys.
 */
export async function findCategoryForecastsForWindows(
  supabaseClient,
  { junctionIds, scenarioId, start, end },
) {
  if (!Array.isArray(junctionIds) || junctionIds.length === 0) return [];

  const data = await executeSupabaseRead(supabaseClient, (client) => {
    let query = client
      .from('traffic_forecasts')
      .select(FORECAST_SELECT_COLUMNS)
      .not('vehicle_category_id', 'is', null)
      .in('junction_id', junctionIds)
      .eq('is_predicted', true);

    if (scenarioId) query = query.eq('scenario_id', scenarioId);
    if (start) query = query.gte('target_interval_start', start);
    if (end) query = query.lte('target_interval_end', end);

    return query.order('target_interval_start', { ascending: true }).limit(1000);
  });

  return Array.isArray(data) ? data : [];
}

/**
 * Finds a single forecast record by UUID.
 */
export async function findForecastById(supabaseClient, forecastId) {
  const data = await executeSupabaseRead(supabaseClient, (client) =>
    client
      .from('traffic_forecasts')
      .select(FORECAST_SELECT_COLUMNS)
      .eq('id', forecastId)
      .maybeSingle(),
  );

  return data ?? null;
}

/**
 * Fetches actual simulated observations for forecast-vs-actual comparison.
 */
export async function findActualObservationsForComparison(
  supabaseClient,
  { junctionIds, scenarioId, start, end },
) {
  if (!Array.isArray(junctionIds) || junctionIds.length === 0) return [];

  const data = await executeSupabaseRead(supabaseClient, (client) => {
    let query = client
      .from('traffic_observations')
      .select(
        'id, junction_id, scenario_id, interval_start, interval_end, total_vehicles, total_pcu, congestion_index, congestion_level',
      )
      .in('junction_id', junctionIds)
      .eq('is_simulated', true);

    if (scenarioId) query = query.eq('scenario_id', scenarioId);
    if (start) query = query.gte('interval_start', start);
    if (end) query = query.lte('interval_end', end);

    return query.order('interval_start', { ascending: true }).limit(1000);
  });

  return Array.isArray(data) ? data : [];
}

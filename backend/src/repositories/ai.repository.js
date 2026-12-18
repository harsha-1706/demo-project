import { executeSupabaseRead } from '../utils/errors.js';

const AI_FORECAST_SELECT_COLUMNS =
  'id, junction_id, scenario_id, vehicle_category_id, target_interval_start, target_interval_end, horizon_minutes, predicted_vehicle_count, predicted_pcu, predicted_congestion_index, predicted_congestion_level, confidence_lower, confidence_upper, confidence_score, model_name, model_version, forecast_generated_at, is_predicted, is_simulated_basis, junctions(id, code, name, corridor, junction_type), vehicle_categories(id, code, name, display_order)';

/**
 * Retrieves prior simulated observations (including vehicle category counts and
 * turning movements) strictly completed at or before beforeTimestamp.
 */
export async function findHistoricalObservationsForAi(
  supabaseClient,
  { junctionId, scenarioId, beforeTimestamp = null, limit = 192 },
) {
  const data = await executeSupabaseRead(supabaseClient, (client) => {
    let query = client
      .from('traffic_observations')
      .select(
        'id, junction_id, scenario_id, interval_start, interval_end, interval_minutes, total_vehicles, total_pcu, congestion_index, congestion_level, observation_vehicle_counts(vehicle_category_id, vehicle_count, pcu_equivalent), turning_movements(movement_type, vehicle_count)',
      )
      .eq('junction_id', junctionId)
      .eq('scenario_id', scenarioId)
      .eq('is_simulated', true);

    if (beforeTimestamp) {
      query = query.lte('interval_end', beforeTimestamp);
    }

    return query.order('interval_start', { ascending: false }).limit(limit);
  });

  return Array.isArray(data) ? data : [];
}

/**
 * Queries stored ML predictions from public.traffic_forecasts filtered by model_name.
 */
export async function findStoredMlPredictions(
  supabaseClient,
  { modelName = 'traffic_ml_model_v1', junctionId, scenarioId, start, end, horizonMinutes, limit = 200 },
) {
  const data = await executeSupabaseRead(supabaseClient, (client) => {
    let query = client
      .from('traffic_forecasts')
      .select(AI_FORECAST_SELECT_COLUMNS)
      .is('vehicle_category_id', null)
      .eq('is_predicted', true)
      .eq('model_name', modelName);

    if (junctionId) query = query.eq('junction_id', junctionId);
    if (scenarioId) query = query.eq('scenario_id', scenarioId);
    if (start) query = query.gte('target_interval_start', start);
    if (end) query = query.lte('target_interval_end', end);
    if (horizonMinutes) query = query.eq('horizon_minutes', horizonMinutes);

    return query
      .order('target_interval_start', { ascending: true })
      .order('forecast_generated_at', { ascending: false })
      .limit(limit);
  });

  return Array.isArray(data) ? data : [];
}

/**
 * Queries stored ML category-level rows matching the target interval window.
 */
export async function findStoredMlCategoryPredictions(
  supabaseClient,
  { modelName = 'traffic_ml_model_v1', junctionIds, scenarioId, start, end },
) {
  if (!Array.isArray(junctionIds) || junctionIds.length === 0) return [];

  const data = await executeSupabaseRead(supabaseClient, (client) => {
    let query = client
      .from('traffic_forecasts')
      .select(AI_FORECAST_SELECT_COLUMNS)
      .not('vehicle_category_id', 'is', null)
      .in('junction_id', junctionIds)
      .eq('is_predicted', true)
      .eq('model_name', modelName);

    if (scenarioId) query = query.eq('scenario_id', scenarioId);
    if (start) query = query.gte('target_interval_start', start);
    if (end) query = query.lte('target_interval_end', end);

    return query.order('target_interval_start', { ascending: true }).limit(1000);
  });

  return Array.isArray(data) ? data : [];
}

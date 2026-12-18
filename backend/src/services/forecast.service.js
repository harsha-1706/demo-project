import { computeEvaluationMetrics } from '../forecasting/forecast-patterns.js';
import {
  FORECAST_MODEL_NAME,
  FORECAST_MODEL_VERSION,
  generateJunctionForecastRows,
} from '../forecasting/forecast-engine.js';
import {
  findActualObservationsForComparison,
  findAggregateForecasts,
  findCategoryForecastsForWindows,
  findForecastById,
  findHistoricalObservationsForJunction,
  insertForecastsBatch,
} from '../repositories/forecast.repository.js';
import {
  findActiveJunctionById,
  findActiveJunctions,
} from '../repositories/junction.repository.js';
import {
  findActiveJunctionsByIds,
  findDefaultScenario,
  findScenarioByCode,
  findScenarioById,
} from '../repositories/simulation.repository.js';
import { findAllVehicleCategories } from '../repositories/vehicle-category.repository.js';
import { estimateAverageSpeedKmh } from '../simulation/traffic-patterns.js';
import { createAppError } from '../utils/errors.js';
import { parseAnalyticsFilters } from './analytics.service.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_HORIZONS = new Set([15, 30, 60, 120]);
const FORECAST_INTERVAL_MINUTES = 15;
const MAX_JUNCTIONS_PER_FORECAST = 10;
const DEFAULT_FORECAST_LIMIT = 200;
const MAX_FORECAST_LIMIT = 500;

function parseHorizonMinutes(rawValue, required = false) {
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    if (required) {
      throw createAppError(
        400,
        'INVALID_HORIZON_MINUTES',
        'horizonMinutes is required and must be one of: 15, 30, 60, 120.',
      );
    }
    return null;
  }

  const parsed = Number(rawValue);
  if (!Number.isInteger(parsed) || !ALLOWED_HORIZONS.has(parsed)) {
    throw createAppError(
      400,
      'INVALID_HORIZON_MINUTES',
      'horizonMinutes must be one of: 15, 30, 60, 120.',
    );
  }
  return parsed;
}

function buildIntervalGroupKey(row) {
  return [
    row.junction_id,
    row.scenario_id || 'real',
    Date.parse(row.target_interval_start),
    Date.parse(row.target_interval_end),
    Date.parse(row.forecast_generated_at),
    row.model_name,
    row.model_version,
  ].join('|');
}

function mapForecastRecord(row, categoryRows = []) {
  const junctionType = row.junctions?.junction_type || 'signalized_4way';
  const predictedCongestionIdx = Number(row.predicted_congestion_index);

  const mapped = {
    id: row.id,
    junctionId: row.junction_id,
    junctionCode: row.junctions?.code ?? null,
    junctionName: row.junctions?.name ?? null,
    corridor: row.junctions?.corridor ?? null,
    scenarioId: row.scenario_id ?? null,
    targetIntervalStart: row.target_interval_start,
    targetIntervalEnd: row.target_interval_end,
    horizonMinutes: Number(row.horizon_minutes),
    predictedVehicleCount: Number(row.predicted_vehicle_count),
    predictedPcu: row.predicted_pcu !== null && row.predicted_pcu !== undefined ? Number(row.predicted_pcu) : null,
    predictedCongestionIndex: predictedCongestionIdx,
    predictedCongestionLevel: row.predicted_congestion_level,
    estimatedSpeedKmh: estimateAverageSpeedKmh(predictedCongestionIdx, junctionType),
    confidenceLower: row.confidence_lower !== null ? Number(row.confidence_lower) : null,
    confidenceUpper: row.confidence_upper !== null ? Number(row.confidence_upper) : null,
    confidenceScore: row.confidence_score !== null ? Number(row.confidence_score) : null,
    modelName: row.model_name,
    modelVersion: row.model_version,
    forecastGeneratedAt: row.forecast_generated_at,
    isPredicted: Boolean(row.is_predicted),
    isSimulatedBasis: Boolean(row.is_simulated_basis),
  };

  if (row.vehicle_category_id && row.vehicle_categories) {
    mapped.vehicleCategory = {
      id: row.vehicle_category_id,
      code: row.vehicle_categories.code,
      name: row.vehicle_categories.name,
      displayOrder: Number(row.vehicle_categories.display_order),
    };
  } else {
    mapped.categoryBreakdown = [...categoryRows]
      .sort(
        (a, b) =>
          Number(a.vehicle_categories?.display_order ?? 99) -
          Number(b.vehicle_categories?.display_order ?? 99),
      )
      .map((cat) => ({
        id: cat.id,
        vehicleCategoryId: cat.vehicle_category_id,
        code: cat.vehicle_categories?.code ?? null,
        name: cat.vehicle_categories?.name ?? null,
        displayOrder: cat.vehicle_categories?.display_order
          ? Number(cat.vehicle_categories.display_order)
          : null,
        predictedVehicleCount: Number(cat.predicted_vehicle_count),
        predictedPcu: cat.predicted_pcu !== null ? Number(cat.predicted_pcu) : null,
      }));
  }

  return mapped;
}

function validateGenerateForecastInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw createAppError(400, 'INVALID_REQUEST', 'Request body must be a JSON object.');
  }

  const { scenarioId, scenarioCode, junctionIds, startTimestamp, horizonMinutes, intervalMinutes } =
    input;

  if (scenarioId !== undefined && scenarioId !== null) {
    if (typeof scenarioId !== 'string' || !UUID_REGEX.test(scenarioId.trim())) {
      throw createAppError(400, 'INVALID_SCENARIO_ID', 'scenarioId must be a valid UUID.');
    }
  }

  if (scenarioCode !== undefined && scenarioCode !== null) {
    if (typeof scenarioCode !== 'string' || scenarioCode.trim().length === 0) {
      throw createAppError(400, 'INVALID_SCENARIO_CODE', 'scenarioCode must be a non-empty string.');
    }
  }

  if (typeof startTimestamp !== 'string' || startTimestamp.trim().length === 0) {
    throw createAppError(
      400,
      'INVALID_START_TIMESTAMP',
      'startTimestamp is required and must be a valid ISO-8601 UTC timestamp.',
    );
  }
  const parsedStart = new Date(startTimestamp);
  if (Number.isNaN(parsedStart.getTime())) {
    throw createAppError(
      400,
      'INVALID_START_TIMESTAMP',
      'startTimestamp must be a valid ISO-8601 UTC timestamp.',
    );
  }

  const parsedHorizon = parseHorizonMinutes(horizonMinutes, true);

  if (intervalMinutes !== undefined && intervalMinutes !== null) {
    if (Number(intervalMinutes) !== FORECAST_INTERVAL_MINUTES) {
      throw createAppError(
        400,
        'INVALID_INTERVAL_MINUTES',
        `Forecast intervalMinutes must be ${FORECAST_INTERVAL_MINUTES} minutes.`,
      );
    }
  }

  let normalizedJunctionIds = null;
  if (junctionIds !== undefined && junctionIds !== null) {
    if (!Array.isArray(junctionIds) || junctionIds.length === 0) {
      throw createAppError(
        400,
        'INVALID_JUNCTION_IDS',
        'junctionIds must be a non-empty array of junction UUIDs.',
      );
    }
    if (junctionIds.length > MAX_JUNCTIONS_PER_FORECAST) {
      throw createAppError(
        400,
        'TOO_MANY_JUNCTIONS',
        `A single forecast generation supports at most ${MAX_JUNCTIONS_PER_FORECAST} junctions.`,
      );
    }
    const uniqueIds = new Set();
    for (const id of junctionIds) {
      if (typeof id !== 'string' || !UUID_REGEX.test(id.trim())) {
        throw createAppError(400, 'INVALID_JUNCTION_IDS', 'All junctionIds must be valid UUIDs.');
      }
      uniqueIds.add(id.trim());
    }
    normalizedJunctionIds = Array.from(uniqueIds);
  }

  return {
    scenarioId: scenarioId ? scenarioId.trim() : null,
    scenarioCode: scenarioCode ? scenarioCode.trim() : null,
    junctionIds: normalizedJunctionIds,
    startTimestamp: parsedStart.toISOString(),
    horizonMinutes: parsedHorizon,
    intervalMinutes: FORECAST_INTERVAL_MINUTES,
  };
}

/**
 * POST /api/v1/forecasts/generate
 */
export async function generateShortTermForecasts(supabaseClient, rawInput) {
  const params = validateGenerateForecastInput(rawInput);

  let scenario = null;
  if (params.scenarioId) {
    scenario = await findScenarioById(supabaseClient, params.scenarioId);
  } else if (params.scenarioCode) {
    scenario = await findScenarioByCode(supabaseClient, params.scenarioCode);
  } else {
    scenario = await findDefaultScenario(supabaseClient);
  }

  if (!scenario) {
    throw createAppError(404, 'SCENARIO_NOT_FOUND', 'Active simulation scenario not found.');
  }

  const junctions = params.junctionIds
    ? await findActiveJunctionsByIds(supabaseClient, params.junctionIds)
    : await findActiveJunctions(supabaseClient);

  if (params.junctionIds && junctions.length !== params.junctionIds.length) {
    throw createAppError(
      404,
      'JUNCTION_NOT_FOUND',
      'One or more requested active junctions were not found.',
    );
  }

  if (junctions.length === 0) {
    throw createAppError(
      400,
      'NO_ACTIVE_JUNCTIONS',
      'No active junctions are available for forecasting.',
    );
  }

  if (junctions.length > MAX_JUNCTIONS_PER_FORECAST) {
    throw createAppError(
      400,
      'TOO_MANY_JUNCTIONS',
      `Forecast generation supports at most ${MAX_JUNCTIONS_PER_FORECAST} junctions per request.`,
    );
  }

  const vehicleCategories = await findAllVehicleCategories(supabaseClient);
  if (vehicleCategories.length !== 7) {
    throw createAppError(
      500,
      'INVALID_VEHICLE_CATEGORIES',
      `Expected 7 seeded vehicle categories, found ${vehicleCategories.length}.`,
    );
  }

  const allForecastRows = [];
  for (const junction of junctions) {
    const historicalObservations = await findHistoricalObservationsForJunction(supabaseClient, {
      junctionId: junction.id,
      scenarioId: scenario.id,
      beforeTimestamp: params.startTimestamp,
    });

    const junctionRows = generateJunctionForecastRows({
      junction,
      scenario,
      vehicleCategories,
      historicalObservations,
      startTimestamp: params.startTimestamp,
      horizonMinutes: params.horizonMinutes,
      intervalMinutes: params.intervalMinutes,
    });
    allForecastRows.push(...junctionRows);
  }

  const rpcSummary = await insertForecastsBatch(supabaseClient, allForecastRows);
  const stepsPerJunction = params.horizonMinutes / params.intervalMinutes;
  const startDate = new Date(params.startTimestamp);
  const endDate = new Date(startDate.getTime() + params.horizonMinutes * 60 * 1000);

  return {
    forecastGeneratedAt: params.startTimestamp,
    modelName: FORECAST_MODEL_NAME,
    modelVersion: FORECAST_MODEL_VERSION,
    scenario: {
      id: scenario.id,
      code: scenario.code,
      name: scenario.name,
    },
    horizonMinutes: params.horizonMinutes,
    intervalMinutes: params.intervalMinutes,
    junctionsProcessed: junctions.length,
    intervalsPerJunction: stepsPerJunction,
    aggregateForecastCount: junctions.length * stepsPerJunction,
    categoryForecastCount: junctions.length * stepsPerJunction * vehicleCategories.length,
    insertedForecasts: Number(rpcSummary?.inserted_forecasts ?? allForecastRows.length),
    forecastRange: {
      start: startDate.toISOString(),
      end: endDate.toISOString(),
    },
    isPredicted: true,
    isSimulatedBasis: true,
  };
}

/**
 * GET /api/v1/forecasts
 */
export async function listForecasts(supabaseClient, query = {}) {
  const filters = parseAnalyticsFilters(query, {
    allowJunctionId: true,
    allowLimit: true,
    defaultLimit: DEFAULT_FORECAST_LIMIT,
    maxLimit: MAX_FORECAST_LIMIT,
  });
  const horizonMinutes = parseHorizonMinutes(query.horizonMinutes, false);
  const limit = filters.limit;

  if (filters.junctionId) {
    const junction = await findActiveJunctionById(supabaseClient, filters.junctionId);
    if (!junction) {
      throw createAppError(404, 'JUNCTION_NOT_FOUND', 'Active junction not found.');
    }
  }

  const resolvedModelName =
    typeof query.modelName === 'string' && query.modelName.trim().length > 0
      ? query.modelName.trim()
      : FORECAST_MODEL_NAME;

  const aggregateRows = await findAggregateForecasts(supabaseClient, {
    junctionId: filters.junctionId,
    scenarioId: filters.scenarioId,
    start: filters.start,
    end: filters.end,
    horizonMinutes,
    modelName: resolvedModelName,
    limit,
  });

  if (aggregateRows.length === 0) {
    return [];
  }

  const junctionIds = Array.from(new Set(aggregateRows.map((r) => r.junction_id)));
  const minStart = aggregateRows.reduce(
    (min, r) => (Date.parse(r.target_interval_start) < Date.parse(min) ? r.target_interval_start : min),
    aggregateRows[0].target_interval_start,
  );
  const maxEnd = aggregateRows.reduce(
    (max, r) => (Date.parse(r.target_interval_end) > Date.parse(max) ? r.target_interval_end : max),
    aggregateRows[0].target_interval_end,
  );

  const categoryRows = await findCategoryForecastsForWindows(supabaseClient, {
    junctionIds,
    scenarioId: filters.scenarioId,
    start: minStart,
    end: maxEnd,
  });

  const categoriesByKey = new Map();
  for (const catRow of categoryRows) {
    const key = buildIntervalGroupKey(catRow);
    const list = categoriesByKey.get(key) || [];
    list.push(catRow);
    categoriesByKey.set(key, list);
  }

  return aggregateRows.map((agg) =>
    mapForecastRecord(agg, categoriesByKey.get(buildIntervalGroupKey(agg)) || []),
  );
}

/**
 * GET /api/v1/forecasts/:id
 */
export async function getForecastById(supabaseClient, forecastIdParam) {
  const id = typeof forecastIdParam === 'string' ? forecastIdParam.trim() : '';
  if (!UUID_REGEX.test(id)) {
    throw createAppError(400, 'INVALID_ID', 'Invalid forecast ID. Expected a valid UUID.');
  }

  const row = await findForecastById(supabaseClient, id);
  if (!row) {
    throw createAppError(404, 'FORECAST_NOT_FOUND', 'Forecast record not found.');
  }

  if (!row.vehicle_category_id) {
    const categoryRows = await findCategoryForecastsForWindows(supabaseClient, {
      junctionIds: [row.junction_id],
      scenarioId: row.scenario_id,
      start: row.target_interval_start,
      end: row.target_interval_end,
    });
    const key = buildIntervalGroupKey(row);
    return mapForecastRecord(
      row,
      categoryRows.filter((c) => buildIntervalGroupKey(c) === key),
    );
  }

  return mapForecastRecord(row);
}

/**
 * GET /api/v1/forecasts/junctions/:id
 */
export async function listJunctionForecasts(supabaseClient, junctionIdParam, query = {}) {
  const junctionId = typeof junctionIdParam === 'string' ? junctionIdParam.trim() : '';
  if (!UUID_REGEX.test(junctionId)) {
    throw createAppError(400, 'INVALID_ID', 'Invalid junction ID. Expected a valid UUID.');
  }

  const junction = await findActiveJunctionById(supabaseClient, junctionId);
  if (!junction) {
    throw createAppError(404, 'JUNCTION_NOT_FOUND', 'Active junction not found.');
  }

  const forecasts = await listForecasts(supabaseClient, { ...query, junctionId });
  return {
    junction: {
      id: junction.id,
      code: junction.code,
      name: junction.name,
      corridor: junction.corridor ?? null,
    },
    forecasts,
  };
}

/**
 * GET /api/v1/forecasts/compare
 */
export async function compareForecastsWithObservations(supabaseClient, query = {}) {
  const filters = parseAnalyticsFilters(query, {
    allowJunctionId: true,
    allowLimit: true,
    defaultLimit: DEFAULT_FORECAST_LIMIT,
    maxLimit: MAX_FORECAST_LIMIT,
  });
  const horizonMinutes = parseHorizonMinutes(query.horizonMinutes, false);
  const limit = filters.limit;

  if (filters.junctionId) {
    const junction = await findActiveJunctionById(supabaseClient, filters.junctionId);
    if (!junction) {
      throw createAppError(404, 'JUNCTION_NOT_FOUND', 'Active junction not found.');
    }
  }

  const resolvedModelName =
    typeof query.modelName === 'string' && query.modelName.trim().length > 0
      ? query.modelName.trim()
      : FORECAST_MODEL_NAME;

  const forecasts = await findAggregateForecasts(supabaseClient, {
    junctionId: filters.junctionId,
    scenarioId: filters.scenarioId,
    start: filters.start,
    end: filters.end,
    horizonMinutes,
    modelName: resolvedModelName,
    limit,
  });

  if (forecasts.length === 0) {
    return {
      evaluation: computeEvaluationMetrics([]),
      comparisons: [],
      isPredicted: true,
      isSimulatedBasis: true,
    };
  }

  const junctionIds = Array.from(new Set(forecasts.map((f) => f.junction_id)));
  const minStart = forecasts.reduce(
    (min, f) => (Date.parse(f.target_interval_start) < Date.parse(min) ? f.target_interval_start : min),
    forecasts[0].target_interval_start,
  );
  const maxEnd = forecasts.reduce(
    (max, f) => (Date.parse(f.target_interval_end) > Date.parse(max) ? f.target_interval_end : max),
    forecasts[0].target_interval_end,
  );

  const actualObservations = await findActualObservationsForComparison(supabaseClient, {
    junctionIds,
    scenarioId: filters.scenarioId,
    start: minStart,
    end: maxEnd,
  });

  const obsByKey = new Map();
  for (const obs of actualObservations) {
    const key = [
      obs.junction_id,
      obs.scenario_id || 'real',
      Date.parse(obs.interval_start),
      Date.parse(obs.interval_end),
    ].join('|');
    obsByKey.set(key, obs);
  }

  const comparisons = [];
  for (const f of forecasts) {
    const key = [
      f.junction_id,
      f.scenario_id || 'real',
      Date.parse(f.target_interval_start),
      Date.parse(f.target_interval_end),
    ].join('|');
    const actual = obsByKey.get(key);
    if (!actual) continue;

    const actualVehicles = Number(actual.total_vehicles);
    const predictedVehicles = Number(f.predicted_vehicle_count);
    const actualPcu = Number(actual.total_pcu);
    const predictedPcu = Number(f.predicted_pcu ?? 0);
    const vehicleDiff = predictedVehicles - actualVehicles;
    const absErr = Math.abs(vehicleDiff);

    comparisons.push({
      forecastId: f.id,
      observationId: actual.id,
      junctionId: f.junction_id,
      junctionCode: f.junctions?.code ?? null,
      junctionName: f.junctions?.name ?? null,
      targetIntervalStart: f.target_interval_start,
      targetIntervalEnd: f.target_interval_end,
      horizonMinutes: Number(f.horizon_minutes),
      forecastGeneratedAt: f.forecast_generated_at,
      actualVehicles,
      predictedVehicles,
      vehicleDifference: vehicleDiff,
      vehicleAbsoluteError: absErr,
      vehiclePercentageError:
        actualVehicles > 0 ? Number(((absErr / actualVehicles) * 100).toFixed(2)) : null,
      actualPcu,
      predictedPcu,
      pcuDifference: Number((predictedPcu - actualPcu).toFixed(2)),
      actualCongestionIndex: Number(actual.congestion_index),
      predictedCongestionIndex: Number(f.predicted_congestion_index),
      actualCongestionLevel: actual.congestion_level,
      predictedCongestionLevel: f.predicted_congestion_level,
      isPredicted: true,
      isSimulatedBasis: true,
    });
  }

  return {
    evaluation: computeEvaluationMetrics(comparisons),
    comparisons,
    isPredicted: true,
    isSimulatedBasis: true,
  };
}

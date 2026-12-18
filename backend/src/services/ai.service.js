import {
  findHistoricalObservationsForAi,
  findStoredMlCategoryPredictions,
  findStoredMlPredictions,
} from '../repositories/ai.repository.js';
import { insertForecastsBatch } from '../repositories/forecast.repository.js';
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
import { generateGroundedExplanation } from '../ai/llm-explainer.js';
import {
  generateMlJunctionPredictions,
  loadMlModelArtifact,
} from '../ai/ml-predictor.js';
import { parseAnalyticsFilters } from './analytics.service.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_HORIZONS = new Set([15, 30, 60, 120]);
const INTERVAL_MINUTES = 15;
const MAX_JUNCTIONS_PER_PREDICT = 10;
const DEFAULT_LIMIT = 200;
const MAX_LIMIT = 500;

function parseHorizonMinutes(rawValue, defaultValue = null) {
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    return defaultValue;
  }
  const parsed = Number(rawValue);
  if (!Number.isInteger(parsed) || !ALLOWED_HORIZONS.has(parsed)) {
    throw createAppError(
      400,
      'INVALID_HORIZON_MINUTES',
      'predictionHorizon / horizonMinutes must be one of: 15, 30, 60, 120.',
    );
  }
  return parsed;
}

function validatePredictInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw createAppError(400, 'INVALID_REQUEST', 'Request body must be a JSON object.');
  }

  const {
    junctionId,
    junctionIds,
    scenarioId,
    scenarioCode,
    startTimestamp,
    horizonMinutes,
    predictionHorizon,
    intervalMinutes,
    persist = false,
    includeExplanation = true,
  } = input;

  if (scenarioId !== undefined && scenarioId !== null && String(scenarioId).trim() !== '') {
    if (typeof scenarioId !== 'string' || !UUID_REGEX.test(scenarioId.trim())) {
      throw createAppError(400, 'INVALID_SCENARIO_ID', 'scenarioId must be a valid UUID.');
    }
  }

  if (scenarioCode !== undefined && scenarioCode !== null && String(scenarioCode).trim() !== '') {
    if (typeof scenarioCode !== 'string' || scenarioCode.trim().length === 0) {
      throw createAppError(400, 'INVALID_SCENARIO_CODE', 'scenarioCode must be a non-empty string.');
    }
  }

  if (intervalMinutes !== undefined && intervalMinutes !== null) {
    if (Number(intervalMinutes) !== INTERVAL_MINUTES) {
      throw createAppError(
        400,
        'INVALID_INTERVAL_MINUTES',
        `ML predictions support ${INTERVAL_MINUTES}-minute intervals only.`,
      );
    }
  }

  let parsedStartIso = null;
  if (startTimestamp !== undefined && startTimestamp !== null && String(startTimestamp).trim() !== '') {
    if (typeof startTimestamp !== 'string') {
      throw createAppError(
        400,
        'INVALID_START_TIMESTAMP',
        'startTimestamp must be a valid ISO-8601 UTC timestamp.',
      );
    }
    const parsedDate = new Date(startTimestamp);
    if (Number.isNaN(parsedDate.getTime())) {
      throw createAppError(
        400,
        'INVALID_START_TIMESTAMP',
        'startTimestamp must be a valid ISO-8601 UTC timestamp.',
      );
    }
    parsedStartIso = parsedDate.toISOString();
  }

  const resolvedHorizon = parseHorizonMinutes(horizonMinutes ?? predictionHorizon, 60);

  let targetJunctionIds = null;
  if (junctionId !== undefined && junctionId !== null && String(junctionId).trim() !== '') {
    if (typeof junctionId !== 'string' || !UUID_REGEX.test(junctionId.trim())) {
      throw createAppError(400, 'INVALID_JUNCTION_ID', 'junctionId must be a valid UUID.');
    }
    targetJunctionIds = [junctionId.trim()];
  } else if (junctionIds !== undefined && junctionIds !== null) {
    if (!Array.isArray(junctionIds) || junctionIds.length === 0) {
      throw createAppError(
        400,
        'INVALID_JUNCTION_IDS',
        'junctionIds must be a non-empty array of junction UUIDs.',
      );
    }
    if (junctionIds.length > MAX_JUNCTIONS_PER_PREDICT) {
      throw createAppError(
        400,
        'TOO_MANY_JUNCTIONS',
        `A single prediction request supports at most ${MAX_JUNCTIONS_PER_PREDICT} junctions.`,
      );
    }
    const unique = new Set();
    for (const id of junctionIds) {
      if (typeof id !== 'string' || !UUID_REGEX.test(id.trim())) {
        throw createAppError(400, 'INVALID_JUNCTION_IDS', 'All junctionIds must be valid UUIDs.');
      }
      unique.add(id.trim());
    }
    targetJunctionIds = Array.from(unique);
  }

  return {
    targetJunctionIds,
    scenarioId: scenarioId ? String(scenarioId).trim() : null,
    scenarioCode: scenarioCode ? String(scenarioCode).trim() : null,
    startTimestamp: parsedStartIso,
    horizonMinutes: resolvedHorizon,
    intervalMinutes: INTERVAL_MINUTES,
    persist: Boolean(persist),
    includeExplanation: Boolean(includeExplanation),
  };
}

function buildStoredGroupKey(row) {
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

function mapStoredPredictionRow(row, categoryRows = []) {
  const junctionType = row.junctions?.junction_type || 'signalized_4way';
  const congIdx = Number(row.predicted_congestion_index);
  return {
    id: row.id,
    junctionId: row.junction_id,
    junctionCode: row.junctions?.code ?? null,
    junctionName: row.junctions?.name ?? null,
    corridor: row.junctions?.corridor ?? null,
    scenarioId: row.scenario_id ?? null,
    timestamp: row.target_interval_start,
    intervalEnd: row.target_interval_end,
    horizonMinutes: Number(row.horizon_minutes),
    predictedVehicleCount: Number(row.predicted_vehicle_count),
    predictedPCU: row.predicted_pcu !== null ? Number(row.predicted_pcu) : null,
    predictedCongestionIndex: congIdx,
    congestionTier: row.predicted_congestion_level,
    congestionLevel:
      row.predicted_congestion_level.charAt(0).toUpperCase() +
      row.predicted_congestion_level.slice(1),
    estimatedSpeedKmh: estimateAverageSpeedKmh(congIdx, junctionType),
    confidenceLower: row.confidence_lower !== null ? Number(row.confidence_lower) : null,
    confidenceUpper: row.confidence_upper !== null ? Number(row.confidence_upper) : null,
    confidenceScore: row.confidence_score !== null ? Number(row.confidence_score) : null,
    model: row.model_name,
    modelVersion: row.model_version,
    forecastGeneratedAt: row.forecast_generated_at,
    isPredicted: true,
    isSimulationData: true,
    dataSource: 'synthetic_historical_observations',
    categoryBreakdown: [...categoryRows]
      .sort(
        (a, b) =>
          Number(a.vehicle_categories?.display_order ?? 99) -
          Number(b.vehicle_categories?.display_order ?? 99),
      )
      .map((cat) => ({
        categoryCode: cat.vehicle_categories?.code ?? null,
        categoryName: cat.vehicle_categories?.name ?? null,
        predictedVehicleCount: Number(cat.predicted_vehicle_count),
        predictedPcu: cat.predicted_pcu !== null ? Number(cat.predicted_pcu) : null,
      })),
  };
}

/**
 * POST /api/v1/ai/predict
 */
export async function predictTrafficWithMl(supabaseClient, rawInput, options = {}) {
  const params = validatePredictInput(rawInput);
  const artifact = options.artifact ?? loadMlModelArtifact();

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

  const junctions = params.targetJunctionIds
    ? await findActiveJunctionsByIds(supabaseClient, params.targetJunctionIds)
    : await findActiveJunctions(supabaseClient);

  if (params.targetJunctionIds && junctions.length !== params.targetJunctionIds.length) {
    throw createAppError(
      404,
      'JUNCTION_NOT_FOUND',
      'One or more requested active junctions were not found.',
    );
  }

  if (junctions.length === 0) {
    throw createAppError(400, 'NO_ACTIVE_JUNCTIONS', 'No active junctions are available.');
  }

  const vehicleCategories = await findAllVehicleCategories(supabaseClient);
  if (vehicleCategories.length === 0) {
    throw createAppError(500, 'INVALID_VEHICLE_CATEGORIES', 'Seeded vehicle categories are missing.');
  }

  const junctionResults = [];
  const allDbRows = [];

  for (const junction of junctions) {
    const historicalObs = await findHistoricalObservationsForAi(supabaseClient, {
      junctionId: junction.id,
      scenarioId: scenario.id,
      beforeTimestamp: params.startTimestamp,
      limit: 192,
    });

    if (historicalObs.length === 0) {
      throw createAppError(
        400,
        'INSUFFICIENT_HISTORICAL_DATA',
        `No historical observations found for junction ${junction.code}.`,
      );
    }

    const effectiveOrigin =
      params.startTimestamp ||
      historicalObs.reduce(
        (latest, obs) =>
          Date.parse(obs.interval_end) > Date.parse(latest) ? obs.interval_end : latest,
        historicalObs[0].interval_end,
      );

    const mlResult = generateMlJunctionPredictions({
      artifact,
      junction,
      scenario,
      vehicleCategories,
      historicalObservations: historicalObs,
      startTimestamp: effectiveOrigin,
      horizonMinutes: params.horizonMinutes,
      intervalMinutes: params.intervalMinutes,
    });

    junctionResults.push({
      junctionId: junction.id,
      junctionCode: junction.code,
      junctionName: junction.name,
      corridor: junction.corridor ?? null,
      predictionOrigin: effectiveOrigin,
      continuity: mlResult.continuity,
      predictions: mlResult.predictions,
      analyticsSummary: mlResult.analyticsSummary,
    });

    allDbRows.push(...mlResult.forecastDbRows);
  }

  let storageStatus = 'not_requested';
  let insertedForecasts = 0;
  if (params.persist && allDbRows.length > 0) {
    try {
      const rpcRes = await insertForecastsBatch(supabaseClient, allDbRows);
      insertedForecasts = Number(rpcRes?.inserted_forecasts ?? allDbRows.length);
      storageStatus = 'stored';
    } catch (err) {
      if (err.code === 'DUPLICATE_RECORD') {
        storageStatus = 'already_stored';
      } else {
        throw err;
      }
    }
  }

  const primary = junctionResults[0];
  const sortedByVolume = [...junctionResults].sort(
    (a, b) =>
      b.analyticsSummary.trend.averagePredictedVehicles -
      a.analyticsSummary.trend.averagePredictedVehicles,
  );
  const busiest = sortedByVolume[0];
  const comparativeJunctionNote =
    junctionResults.length > 1
      ? `Across ${junctionResults.length} evaluated junctions, ${busiest.junctionName} (${busiest.junctionCode}) has the highest predicted average load at ${busiest.analyticsSummary.trend.averagePredictedVehicles} vehicles/interval.`
      : null;

  const explanationAnalytics = {
    ...primary.analyticsSummary,
    comparativeJunctionNote,
  };

  const explanation = params.includeExplanation
    ? await generateGroundedExplanation(explanationAnalytics, options.explainerOptions)
    : null;

  return {
    junctionId: primary.junctionId,
    junctionCode: primary.junctionCode,
    junctionName: primary.junctionName,
    predictionOrigin: primary.predictionOrigin,
    continuity: primary.continuity,
    predictionHorizon: params.horizonMinutes,
    intervalMinutes: params.intervalMinutes,
    unit: 'vehicles',
    predictions: primary.predictions,
    analyticsSummary: explanationAnalytics,
    junctionResults,
    explanation,
    model: artifact.modelName,
    modelVersion: artifact.modelVersion,
    modelType: artifact.selectedModelType,
    storageStatus,
    insertedForecasts,
    dataSource: 'synthetic_historical_observations',
    isSimulationData: true,
    isPredicted: true,
  };
}

/**
 * GET /api/v1/ai/predictions
 */
export async function listAiPredictions(supabaseClient, query = {}, options = {}) {
  const filters = parseAnalyticsFilters(query, {
    allowJunctionId: true,
    allowLimit: true,
    defaultLimit: DEFAULT_LIMIT,
    maxLimit: MAX_LIMIT,
  });
  const horizonMinutes = parseHorizonMinutes(query.horizonMinutes, null);
  const artifact = options.artifact ?? loadMlModelArtifact();

  const aggRows = await findStoredMlPredictions(supabaseClient, {
    modelName: artifact.modelName,
    junctionId: filters.junctionId,
    scenarioId: filters.scenarioId,
    start: filters.start,
    end: filters.end,
    horizonMinutes,
    limit: filters.limit,
  });

  if (aggRows.length === 0) return [];

  const junctionIds = Array.from(new Set(aggRows.map((r) => r.junction_id)));
  const minStart = aggRows.reduce(
    (min, r) => (Date.parse(r.target_interval_start) < Date.parse(min) ? r.target_interval_start : min),
    aggRows[0].target_interval_start,
  );
  const maxEnd = aggRows.reduce(
    (max, r) => (Date.parse(r.target_interval_end) > Date.parse(max) ? r.target_interval_end : max),
    aggRows[0].target_interval_end,
  );

  const catRows = await findStoredMlCategoryPredictions(supabaseClient, {
    modelName: artifact.modelName,
    junctionIds,
    scenarioId: filters.scenarioId,
    start: minStart,
    end: maxEnd,
  });

  const catsByKey = new Map();
  for (const c of catRows) {
    const key = buildStoredGroupKey(c);
    if (!catsByKey.has(key)) catsByKey.set(key, []);
    catsByKey.get(key).push(c);
  }

  return aggRows.map((row) =>
    mapStoredPredictionRow(row, catsByKey.get(buildStoredGroupKey(row)) || []),
  );
}

/**
 * GET /api/v1/ai/predictions/:junctionId
 */
export async function getJunctionAiPredictions(
  supabaseClient,
  junctionIdParam,
  query = {},
  options = {},
) {
  const junctionId = typeof junctionIdParam === 'string' ? junctionIdParam.trim() : '';
  if (!UUID_REGEX.test(junctionId)) {
    throw createAppError(400, 'INVALID_ID', 'Invalid junction ID. Expected a valid UUID.');
  }

  const junction = await findActiveJunctionById(supabaseClient, junctionId);
  if (!junction) {
    throw createAppError(404, 'JUNCTION_NOT_FOUND', 'Active junction not found.');
  }

  const stored = await listAiPredictions(supabaseClient, { ...query, junctionId }, options);
  if (stored.length > 0 || query.live === 'false') {
    return {
      junction: {
        id: junction.id,
        code: junction.code,
        name: junction.name,
        corridor: junction.corridor ?? null,
      },
      source: 'stored_predictions',
      predictions: stored,
    };
  }

  const horizonMinutes = parseHorizonMinutes(query.horizonMinutes, 60);
  const livePrediction = await predictTrafficWithMl(
    supabaseClient,
    {
      junctionId,
      horizonMinutes,
      scenarioId: query.scenarioId,
      persist: false,
      includeExplanation: false,
    },
    options,
  );

  return {
    junction: {
      id: junction.id,
      code: junction.code,
      name: junction.name,
      corridor: junction.corridor ?? null,
    },
    source: 'on_demand_ml_inference',
    predictions: livePrediction.predictions,
    analyticsSummary: livePrediction.analyticsSummary,
  };
}

/**
 * GET /api/v1/ai/model/evaluation
 */
export function getAiModelEvaluation(options = {}) {
  const artifact = options.artifact ?? loadMlModelArtifact();
  return {
    ...artifact.evaluation,
    horizonUncertainty: artifact.horizonUncertainty,
  };
}

/**
 * POST /api/v1/ai/explain
 */
export async function explainAiPredictions(supabaseClient, rawInput, options = {}) {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    throw createAppError(400, 'INVALID_REQUEST', 'Request body must be a JSON object.');
  }

  let analytics = rawInput.analyticsSummary || rawInput.analytics || null;
  let predictionPayload = null;

  if (!analytics) {
    predictionPayload = await predictTrafficWithMl(
      supabaseClient,
      {
        junctionId: rawInput.junctionId,
        junctionIds: rawInput.junctionIds,
        scenarioId: rawInput.scenarioId,
        scenarioCode: rawInput.scenarioCode,
        startTimestamp: rawInput.startTimestamp,
        horizonMinutes: rawInput.horizonMinutes ?? rawInput.predictionHorizon ?? 60,
        persist: false,
        includeExplanation: false,
      },
      options,
    );
    analytics = predictionPayload.analyticsSummary;
  }

  const explanation = await generateGroundedExplanation(analytics, options.explainerOptions);
  return {
    explanation,
    analyticsSummary: analytics,
    ...(predictionPayload ? { predictions: predictionPayload.predictions } : {}),
    isPredicted: true,
    isSimulationData: true,
    dataSource: 'synthetic_historical_observations',
  };
}

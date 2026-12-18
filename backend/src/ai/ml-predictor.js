import fs from 'node:fs';
import {
  allocateIntegerCounts,
  classifyCongestionLevel,
  estimateAverageSpeedKmh,
  getCategoryWeightsForHour,
  getIstTimeComponents,
  resolveJunctionProfile,
} from '../simulation/traffic-patterns.js';
import { findMatchingTimeOfDayObservations } from '../forecasting/forecast-patterns.js';
import { createAppError } from '../utils/errors.js';
import {
  buildFeatureVector,
  extractContiguousRecentSegment,
} from './feature-engineering.js';

const DEFAULT_ARTIFACT_URL = new URL('./artifacts/traffic_ml_model_v1.json', import.meta.url);
export const MAX_ORIGIN_GAP_MINUTES = 30;

let cachedArtifact = null;

function formatTitleCongestion(level) {
  if (!level) return 'Low';
  return level.charAt(0).toUpperCase() + level.slice(1);
}

/**
 * Loads and validates the exported ML model JSON artifact synchronously.
 * Cached in memory across requests for zero-latency Vercel serverless inference.
 *
 * @param {string | URL} [artifactPath]
 * @param {{ bypassCache?: boolean }} [options]
 */
export function loadMlModelArtifact(artifactPath = DEFAULT_ARTIFACT_URL, options = {}) {
  const isDefaultArtifact = artifactPath === DEFAULT_ARTIFACT_URL;
  if (!options.bypassCache && cachedArtifact && isDefaultArtifact) {
    return cachedArtifact;
  }

  let raw;
  try {
    raw = isDefaultArtifact
      ? fs.readFileSync(new URL('./artifacts/traffic_ml_model_v1.json', import.meta.url), 'utf8')
      : fs.readFileSync(artifactPath, 'utf8');
  } catch {
    throw createAppError(
      500,
      'ML_MODEL_ARTIFACT_MISSING',
      'Trained ML model artifact could not be loaded on the server.',
    );
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw createAppError(
      500,
      'ML_MODEL_ARTIFACT_INVALID',
      'Trained ML model artifact JSON is malformed.',
    );
  }

  if (
    !parsed ||
    !Array.isArray(parsed.featureNames) ||
    !parsed.model ||
    !parsed.model.kind
  ) {
    throw createAppError(
      500,
      'ML_MODEL_ARTIFACT_INVALID',
      'Trained ML model artifact is missing required schema fields.',
    );
  }

  if (artifactPath === DEFAULT_ARTIFACT_URL) {
    cachedArtifact = parsed;
  }
  return parsed;
}

/**
 * Evaluates a single decision tree exported from scikit-learn.
 */
function evalDecisionTree(tree, featureVector) {
  let node = 0;
  const { childrenLeft, childrenRight, feature, threshold, value } = tree;
  while (childrenLeft[node] !== -1) {
    const featIdx = feature[node];
    if (featureVector[featIdx] <= threshold[node]) {
      node = childrenLeft[node];
    } else {
      node = childrenRight[node];
    }
  }
  return Number(value[node]);
}

/**
 * Executes pure-JavaScript inference using the exported scikit-learn model artifact.
 *
 * @param {Record<string, any>} model
 * @param {number[]} featureVector
 */
export function predictSingleStepFromArtifact(model, featureVector, options = {}) {
  const { targetMode = 'direct', lag1Index = -1, wavg8Index = -1 } = options;
  let rawVal;
  if (model.kind === 'ridge_regression') {
    let val = Number(model.intercept);
    for (let i = 0; i < featureVector.length; i += 1) {
      const mean = Number(model.scalerMean[i] ?? 0);
      const scale = Number(model.scalerScale[i] ?? 1) || 1;
      const z = (featureVector[i] - mean) / scale;
      val += Number(model.coef[i] ?? 0) * z;
    }
    rawVal = val;
  } else if (
    model.kind === 'random_forest_regressor' ||
    model.kind === 'extra_trees_regressor'
  ) {
    const trees = model.trees || [];
    if (trees.length === 0) return 0;
    let sum = 0;
    for (const tree of trees) {
      sum += evalDecisionTree(tree, featureVector);
    }
    rawVal = sum / trees.length;
  } else if (model.kind === 'gradient_boosting_regressor') {
    let total = Number(model.initPrediction ?? 0);
    const lr = Number(model.learningRate ?? 0.1);
    for (const tree of model.trees || []) {
      total += lr * evalDecisionTree(tree, featureVector);
    }
    rawVal = total;
  } else {
    throw createAppError(
      500,
      'UNSUPPORTED_ML_MODEL_KIND',
      `Unsupported ML model kind "${model.kind}".`,
    );
  }

  if (targetMode === 'delta_from_wavg_8' && wavg8Index >= 0) {
    return Math.max(0, Number(featureVector[wavg8Index] ?? 0) + rawVal);
  }
  if (targetMode === 'delta_from_lag_1' && lag1Index >= 0) {
    return Math.max(0, Number(featureVector[lag1Index] ?? 0) + rawVal);
  }
  return Math.max(0, rawVal);
}

function computeCategorySharesFromPrior(observations, vehicleCategories, profileKey, targetIstHour) {
  const countsById = new Map();
  let total = 0;
  for (const obs of observations) {
    const rows = Array.isArray(obs.observation_vehicle_counts) ? obs.observation_vehicle_counts : [];
    for (const r of rows) {
      const prev = countsById.get(r.vehicle_category_id) || 0;
      const val = Number(r.vehicle_count ?? 0);
      countsById.set(r.vehicle_category_id, prev + val);
      total += val;
    }
  }

  const priorWeights = getCategoryWeightsForHour(profileKey, targetIstHour);
  const shares = {};
  if (total <= 0) {
    for (const cat of vehicleCategories) {
      shares[cat.code] = priorWeights[cat.code] ?? 1 / vehicleCategories.length;
    }
    return shares;
  }

  for (const cat of vehicleCategories) {
    const observedShare = (countsById.get(cat.id) || 0) / total;
    const priorShare = priorWeights[cat.code] ?? 0;
    shares[cat.code] = 0.8 * observedShare + 0.2 * priorShare;
  }
  return shares;
}

function computeMlIntervalBounds(predictedCount, stepIndex, totalSteps, horizonUncertainty) {
  const safePred = Math.max(0, Math.round(predictedCount));
  const stepHorizonMin = (stepIndex + 1) * 15;
  const bucketKey =
    stepHorizonMin <= 15
      ? '15m'
      : stepHorizonMin <= 30
        ? '30m'
        : stepHorizonMin <= 60
          ? '60m'
          : '120m';
  const stats = horizonUncertainty?.[bucketKey];
  const baseHalfWidth = stats
    ? Math.max(4, Math.round(Number(stats.testRmse ?? stats.residualAbsMean ?? safePred * 0.08)))
    : Math.max(4, Math.round(safePred * (0.07 + stepIndex * 0.015)));

  const confidenceLower = Math.max(0, safePred - baseHalfWidth);
  const confidenceUpper = Math.max(confidenceLower, safePred + baseHalfWidth);
  const horizonDecay = totalSteps > 1 ? (stepIndex / totalSteps) * 0.16 : 0.02;
  const confidenceScore = Number(Math.max(0.58, Math.min(0.93, 0.91 - horizonDecay)).toFixed(3));

  return { confidenceLower, confidenceUpper, confidenceScore };
}

/**
 * Validates timestamp continuity between prior historical observations and the
 * requested prediction origin, filtering malformed intervals and rejecting stale lags.
 */
export function validateHistoricalContinuity({
  historicalObservations,
  startTimestamp,
  junctionCode,
  intervalMinutes = 15,
  maxOriginGapMinutes = MAX_ORIGIN_GAP_MINUTES,
}) {
  const originDate = new Date(startTimestamp);
  const originMs = originDate.getTime();
  if (Number.isNaN(originMs)) {
    throw createAppError(
      400,
      'INVALID_START_TIMESTAMP',
      'startTimestamp must be a valid ISO-8601 UTC timestamp.',
    );
  }

  let malformedCount = 0;
  const validPriorAsc = [];
  for (const obs of Array.isArray(historicalObservations) ? historicalObservations : []) {
    const startMs = Date.parse(obs?.interval_start);
    const endMs = Date.parse(obs?.interval_end);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
      malformedCount += 1;
      continue;
    }
    if (endMs <= originMs) {
      validPriorAsc.push(obs);
    }
  }

  validPriorAsc.sort((a, b) => Date.parse(a.interval_start) - Date.parse(b.interval_start));

  if (validPriorAsc.length === 0) {
    throw createAppError(
      400,
      'INSUFFICIENT_HISTORICAL_DATA',
      `No valid historical observations found prior to ${originDate.toISOString()} for junction ${junctionCode}.`,
    );
  }

  const latestObs = validPriorAsc[validPriorAsc.length - 1];
  const latestEndMs = Date.parse(latestObs.interval_end);
  const originGapMinutes = Number(((originMs - latestEndMs) / 60000).toFixed(2));

  if (originGapMinutes > maxOriginGapMinutes) {
    throw createAppError(
      400,
      'STALE_HISTORICAL_DATA',
      `Latest observation for junction ${junctionCode} ended at ${new Date(latestEndMs).toISOString()} (${originGapMinutes} minutes before origin ${originDate.toISOString()}), exceeding the ${maxOriginGapMinutes}-minute maximum gap.`,
    );
  }

  const recentTail = validPriorAsc.slice(-8);
  let internalGapCount = 0;
  let irregularIntervalCount = 0;
  for (let i = 0; i < recentTail.length; i += 1) {
    const durationMin =
      (Date.parse(recentTail[i].interval_end) - Date.parse(recentTail[i].interval_start)) / 60000;
    if (Math.abs(durationMin - intervalMinutes) > 1) {
      irregularIntervalCount += 1;
    }
    if (i > 0) {
      const prevEndMs = Date.parse(recentTail[i - 1].interval_end);
      const currStartMs = Date.parse(recentTail[i].interval_start);
      if (currStartMs - prevEndMs > 60 * 1000) {
        internalGapCount += 1;
      }
    }
  }

  const contiguousTail = extractContiguousRecentSegment(validPriorAsc, 60);
  let status = 'contiguous';
  if (internalGapCount > 0 || irregularIntervalCount > 0 || malformedCount > 0) {
    status = 'irregular_intervals_detected';
  } else if (originGapMinutes > 1) {
    status = 'minor_gap_detected';
  }

  return {
    priorAsc: validPriorAsc,
    contiguousTail,
    continuity: {
      status,
      originGapMinutes,
      maxAllowedOriginGapMinutes: maxOriginGapMinutes,
      latestObservationEnd: new Date(latestEndMs).toISOString(),
      internalGapCount,
      irregularIntervalCount,
      malformedSkippedCount: malformedCount,
      contiguousLagCount: contiguousTail.length,
    },
  };
}

/**
 * Generates multi-step ML traffic predictions, category breakdowns, historical comparisons,
 * analytics summaries, and optional traffic_forecasts DB rows for one junction.
 */
export function generateMlJunctionPredictions({
  artifact,
  junction,
  scenario,
  vehicleCategories,
  historicalObservations,
  startTimestamp,
  horizonMinutes,
  intervalMinutes = 15,
  maxOriginGapMinutes = MAX_ORIGIN_GAP_MINUTES,
}) {
  if (!Array.isArray(vehicleCategories) || vehicleCategories.length === 0) {
    throw createAppError(500, 'MISSING_VEHICLE_CATEGORIES', 'Vehicle categories are required.');
  }

  const originDate = new Date(startTimestamp);
  const originMs = originDate.getTime();
  const categoryCodeById = new Map(vehicleCategories.map((c) => [c.id, c.code]));
  const categoryIdByCode = new Map(vehicleCategories.map((c) => [c.code, c.id]));

  const { priorAsc, contiguousTail, continuity } = validateHistoricalContinuity({
    historicalObservations,
    startTimestamp,
    junctionCode: junction.code,
    intervalMinutes,
    maxOriginGapMinutes,
  });

  const priorNewestFirst = [...priorAsc].reverse();
  const recent4 = contiguousTail.slice(-4);
  const recentAverageVehicles = Number(
    (recent4.reduce((sum, o) => sum + Number(o.total_vehicles ?? 0), 0) / recent4.length).toFixed(1),
  );
  const recentAveragePcu = Number(
    (recent4.reduce((sum, o) => sum + Number(o.total_pcu ?? 0), 0) / recent4.length).toFixed(2),
  );

  const profileKey = resolveJunctionProfile(junction);
  const junctionType = junction.junction_type ?? junction.junctionType ?? 'signalized_4way';
  const hourlyCapacityPcu = Number(junction.hourly_capacity_pcu ?? junction.hourlyCapacityPcu);
  const intervalCapacityPcu = hourlyCapacityPcu * (intervalMinutes / 60);
  const stepCount = horizonMinutes / intervalMinutes;

  const rollingHistory = [...priorAsc];
  const predictions = [];
  const forecastDbRows = [];
  const categoryTotalsMap = new Map(
    vehicleCategories.map((c) => [
      c.code,
      { categoryCode: c.code, categoryName: c.name, predictedVehicleCount: 0, predictedPcu: 0 },
    ]),
  );

  for (let stepIndex = 0; stepIndex < stepCount; stepIndex += 1) {
    const targetStart = new Date(originMs + stepIndex * intervalMinutes * 60 * 1000);
    const targetEnd = new Date(targetStart.getTime() + intervalMinutes * 60 * 1000);
    const targetIst = getIstTimeComponents(targetStart);

    const featureVector = buildFeatureVector({
      targetStart,
      junction,
      priorHistoryAsc: rollingHistory,
      categoryCodeById,
      featureNames: artifact.featureNames,
    });

    const lag1Index = artifact.featureNames.indexOf('lag_1_vehicles');
    const wavg8Index = artifact.featureNames.indexOf('wavg_8_vehicles');
    const rawPred = predictSingleStepFromArtifact(artifact.model, featureVector, {
      targetMode: artifact.targetMode ?? 'direct',
      lag1Index,
      wavg8Index,
    });
    const predictedVehicleCount = Math.max(0, Math.round(rawPred));

    const todMatches = findMatchingTimeOfDayObservations(priorNewestFirst, targetStart);
    const shareSource = todMatches.length > 0 ? todMatches : priorNewestFirst.slice(0, 8);
    const categoryShares = computeCategorySharesFromPrior(
      shareSource,
      vehicleCategories,
      profileKey,
      targetIst.hour,
    );
    const allocatedCounts = allocateIntegerCounts(predictedVehicleCount, categoryShares);

    let aggregatePcu = 0;
    const categoryBreakdown = [];
    const catDbRows = [];
    const pseudoCatCounts = {};

    for (const category of [...vehicleCategories].sort(
      (a, b) => Number(a.display_order) - Number(b.display_order),
    )) {
      const pcuFactor = Number(category.pcu_factor ?? category.pcuFactor);
      const count = allocatedCounts[category.code] ?? 0;
      const pcu = Number((count * pcuFactor).toFixed(2));
      aggregatePcu += pcu;
      pseudoCatCounts[category.code] = count;

      const catEntry = categoryTotalsMap.get(category.code);
      catEntry.predictedVehicleCount += count;
      catEntry.predictedPcu = Number((catEntry.predictedPcu + pcu).toFixed(2));

      const catCongIdx = Number(Math.min(9.9999, pcu / intervalCapacityPcu).toFixed(4));
      const catBounds = computeMlIntervalBounds(
        count,
        stepIndex,
        stepCount,
        null,
      );

      categoryBreakdown.push({
        categoryCode: category.code,
        categoryName: category.name,
        predictedVehicleCount: count,
        predictedPcu: pcu,
        sharePct:
          predictedVehicleCount > 0
            ? Number(((count / predictedVehicleCount) * 100).toFixed(1))
            : 0,
      });

      if (scenario?.id) {
        catDbRows.push({
          junction_id: junction.id,
          scenario_id: scenario.id,
          vehicle_category_id: categoryIdByCode.get(category.code),
          target_interval_start: targetStart.toISOString(),
          target_interval_end: targetEnd.toISOString(),
          horizon_minutes: horizonMinutes,
          predicted_vehicle_count: count,
          predicted_pcu: pcu,
          predicted_congestion_index: catCongIdx,
          predicted_congestion_level: classifyCongestionLevel(catCongIdx),
          confidence_lower: catBounds.confidenceLower,
          confidence_upper: catBounds.confidenceUpper,
          confidence_score: catBounds.confidenceScore,
          model_name: artifact.modelName,
          model_version: artifact.modelVersion,
          forecast_generated_at: originDate.toISOString(),
          is_predicted: true,
          is_simulated_basis: true,
        });
      }
    }

    aggregatePcu = Number(aggregatePcu.toFixed(2));
    const congestionIndex = Number(
      Math.min(9.9999, aggregatePcu / intervalCapacityPcu).toFixed(4),
    );
    const congestionLevelRaw = classifyCongestionLevel(congestionIndex);
    const estimatedSpeedKmh = estimateAverageSpeedKmh(congestionIndex, junctionType);
    const bounds = computeMlIntervalBounds(
      predictedVehicleCount,
      stepIndex,
      stepCount,
      artifact.horizonUncertainty,
    );

    const todHistoricalAvg =
      todMatches.length > 0
        ? Number(
            (
              todMatches.reduce((s, o) => s + Number(o.total_vehicles ?? 0), 0) / todMatches.length
            ).toFixed(1),
          )
        : null;

    predictions.push({
      timestamp: targetStart.toISOString(),
      intervalEnd: targetEnd.toISOString(),
      predictedVehicleCount,
      predictedPCU: aggregatePcu,
      predictedCongestionIndex: congestionIndex,
      congestionLevel: formatTitleCongestion(congestionLevelRaw),
      congestionTier: congestionLevelRaw,
      estimatedSpeedKmh,
      confidenceLower: bounds.confidenceLower,
      confidenceUpper: bounds.confidenceUpper,
      confidenceScore: bounds.confidenceScore,
      historicalBaselineAtInterval: todHistoricalAvg,
      deltaFromRecentAverage: Number((predictedVehicleCount - recentAverageVehicles).toFixed(1)),
      categoryBreakdown,
    });

    if (scenario?.id) {
      forecastDbRows.push(
        {
          junction_id: junction.id,
          scenario_id: scenario.id,
          vehicle_category_id: null,
          target_interval_start: targetStart.toISOString(),
          target_interval_end: targetEnd.toISOString(),
          horizon_minutes: horizonMinutes,
          predicted_vehicle_count: predictedVehicleCount,
          predicted_pcu: aggregatePcu,
          predicted_congestion_index: congestionIndex,
          predicted_congestion_level: congestionLevelRaw,
          confidence_lower: bounds.confidenceLower,
          confidence_upper: bounds.confidenceUpper,
          confidence_score: bounds.confidenceScore,
          model_name: artifact.modelName,
          model_version: artifact.modelVersion,
          forecast_generated_at: originDate.toISOString(),
          is_predicted: true,
          is_simulated_basis: true,
        },
        ...catDbRows,
      );
    }

    // Feed recursive step into rolling history without touching any future real data
    const latestHist = rollingHistory[rollingHistory.length - 1];
    rollingHistory.push({
      ...latestHist,
      interval_start: targetStart.toISOString(),
      interval_end: targetEnd.toISOString(),
      total_vehicles: predictedVehicleCount,
      total_pcu: aggregatePcu,
      congestion_index: congestionIndex,
      catCounts: pseudoCatCounts,
    });
  }

  const totalPredVehicles = predictions.reduce((s, p) => s + p.predictedVehicleCount, 0);
  const averagePredictedVehicles = Number((totalPredVehicles / predictions.length).toFixed(1));
  const firstVal = predictions[0].predictedVehicleCount;
  const lastVal = predictions[predictions.length - 1].predictedVehicleCount;
  const baselineForDelta = recentAverageVehicles > 0 ? recentAverageVehicles : Math.max(1, firstVal);
  const pctChange = Number(
    (((averagePredictedVehicles - baselineForDelta) / baselineForDelta) * 100).toFixed(1),
  );
  const direction =
    pctChange > 3 ? 'increasing' : pctChange < -3 ? 'decreasing' : 'stable';

  const peakInterval = predictions.reduce(
    (best, cur) => (cur.predictedVehicleCount > best.predictedVehicleCount ? cur : best),
    predictions[0],
  );

  const highCongestionIntervals = predictions
    .filter((p) => p.congestionTier === 'high' || p.congestionTier === 'severe')
    .map((p) => ({
      timestamp: p.timestamp,
      intervalEnd: p.intervalEnd,
      predictedVehicleCount: p.predictedVehicleCount,
      congestionLevel: p.congestionLevel,
    }));

  const dominantCategories = Array.from(categoryTotalsMap.values())
    .map((item) => ({
      ...item,
      sharePct:
        totalPredVehicles > 0
          ? Number(((item.predictedVehicleCount / totalPredVehicles) * 100).toFixed(1))
          : 0,
    }))
    .sort((a, b) => b.predictedVehicleCount - a.predictedVehicleCount);

  return {
    predictions,
    forecastDbRows,
    continuity,
    analyticsSummary: {
      junctionId: junction.id,
      junctionCode: junction.code,
      junctionName: junction.name,
      corridor: junction.corridor ?? null,
      predictionHorizon: horizonMinutes,
      modelName: artifact.modelName,
      modelType: artifact.selectedModelType,
      trend: {
        direction,
        percentChange: pctChange,
        firstPredictedVehicles: firstVal,
        lastPredictedVehicles: lastVal,
        averagePredictedVehicles,
      },
      peakInterval: {
        timestamp: peakInterval.timestamp,
        intervalEnd: peakInterval.intervalEnd,
        predictedVehicleCount: peakInterval.predictedVehicleCount,
        predictedPCU: peakInterval.predictedPCU,
        congestionLevel: peakInterval.congestionLevel,
      },
      highCongestionIntervals,
      dominantCategories,
      historicalComparison: {
        priorIntervalsUsed: priorAsc.length,
        recentAverageVehicles,
        recentAveragePcu,
        predictedAverageVehicles: averagePredictedVehicles,
        deltaVehicles: Number((averagePredictedVehicles - recentAverageVehicles).toFixed(1)),
      },
      continuity,
    },
  };
}

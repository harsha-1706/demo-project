import {
  allocateIntegerCounts,
  classifyCongestionLevel,
  getCategoryWeightsForHour,
  getDiurnalDemandFactor,
  getIstTimeComponents,
  resolveJunctionProfile,
} from '../simulation/traffic-patterns.js';
import { createAppError } from '../utils/errors.js';
import {
  computeConfidenceStats,
  computeDampedTrendDelta,
  computeWeightedRecentAverage,
  findMatchingTimeOfDayObservations,
} from './forecast-patterns.js';

export const FORECAST_MODEL_NAME = 'weighted_diurnal_trend_v1';
export const FORECAST_MODEL_VERSION = 'v1';

function computeCategorySharesFromObservations(observations, vehicleCategories, fallbackProfileKey, targetIstHour) {
  const countsByCategoryId = new Map();
  let totalCounts = 0;

  for (const obs of observations) {
    const counts = Array.isArray(obs.observation_vehicle_counts)
      ? obs.observation_vehicle_counts
      : [];
    for (const row of counts) {
      const prev = countsByCategoryId.get(row.vehicle_category_id) || 0;
      const val = Number(row.vehicle_count ?? 0);
      countsByCategoryId.set(row.vehicle_category_id, prev + val);
      totalCounts += val;
    }
  }

  const fallbackWeights = getCategoryWeightsForHour(fallbackProfileKey, targetIstHour);
  const sharesByCode = {};

  if (totalCounts <= 0) {
    for (const cat of vehicleCategories) {
      sharesByCode[cat.code] = fallbackWeights[cat.code] ?? 1 / vehicleCategories.length;
    }
    return sharesByCode;
  }

  for (const cat of vehicleCategories) {
    const observedShare = (countsByCategoryId.get(cat.id) || 0) / totalCounts;
    const priorShare = fallbackWeights[cat.code] ?? 0;
    sharesByCode[cat.code] = 0.8 * observedShare + 0.2 * priorShare;
  }

  return sharesByCode;
}

/**
 * Generates short-term aggregate and category-level forecast rows for one
 * junction using historical observations strictly prior to startTimestamp.
 */
export function generateJunctionForecastRows({
  junction,
  scenario,
  vehicleCategories,
  historicalObservations,
  startTimestamp,
  horizonMinutes,
  intervalMinutes = 15,
}) {
  if (!Array.isArray(vehicleCategories) || vehicleCategories.length === 0) {
    throw createAppError(500, 'MISSING_VEHICLE_CATEGORIES', 'Vehicle categories are required.');
  }

  const originDate = new Date(startTimestamp);
  const originMs = originDate.getTime();

  // Only use observations strictly completed at or before forecast origin (no future leakage)
  const priorObservations = (Array.isArray(historicalObservations) ? historicalObservations : [])
    .filter((obs) => Date.parse(obs.interval_end) <= originMs)
    .sort((a, b) => Date.parse(b.interval_start) - Date.parse(a.interval_start));

  if (priorObservations.length === 0) {
    throw createAppError(
      400,
      'INSUFFICIENT_HISTORICAL_DATA',
      `No historical observations found prior to ${originDate.toISOString()} for junction ${junction.code}.`,
    );
  }

  const recentSlice = priorObservations.slice(0, 8);
  const recentTotals = recentSlice.map((obs) => Number(obs.total_vehicles ?? 0));
  const recentWeightedAvg = computeWeightedRecentAverage(recentTotals);
  const trendPerStep = computeDampedTrendDelta(recentTotals);

  const originIst = getIstTimeComponents(originDate);
  const profileKey = resolveJunctionProfile(junction);
  const originDiurnalFactor = getDiurnalDemandFactor(originIst.hour, originIst.minute, profileKey);

  const hourlyCapacityPcu = Number(junction.hourly_capacity_pcu ?? junction.hourlyCapacityPcu);
  const intervalCapacityPcu = hourlyCapacityPcu * (intervalMinutes / 60);
  const stepCount = horizonMinutes / intervalMinutes;
  const rows = [];

  for (let stepIndex = 0; stepIndex < stepCount; stepIndex += 1) {
    const targetStart = new Date(originMs + stepIndex * intervalMinutes * 60 * 1000);
    const targetEnd = new Date(targetStart.getTime() + intervalMinutes * 60 * 1000);
    const targetIst = getIstTimeComponents(targetStart);

    // Damped trend contribution decays across longer horizon steps
    const trendDecay = 0.8 ** stepIndex;
    const shortTermProjection = Math.max(
      0,
      recentWeightedAvg + trendPerStep * (stepIndex + 1) * trendDecay,
    );

    const matchingTimeOfDayObs = findMatchingTimeOfDayObservations(priorObservations, targetStart);
    let predictedTotalVehicles;

    if (recentWeightedAvg === 0 && matchingTimeOfDayObs.every((o) => Number(o.total_vehicles) === 0)) {
      predictedTotalVehicles = 0;
    } else if (matchingTimeOfDayObs.length > 0) {
      const todMean =
        matchingTimeOfDayObs.reduce((sum, o) => sum + Number(o.total_vehicles ?? 0), 0) /
        matchingTimeOfDayObs.length;
      // Near-term steps trust recent trend slightly more; longer horizons lean toward time-of-day history
      const todWeight = Math.min(0.6, 0.25 + stepIndex * 0.05);
      predictedTotalVehicles = Math.max(
        0,
        Math.round((1 - todWeight) * shortTermProjection + todWeight * todMean),
      );
    } else {
      // Fallback: scale recent projection using relative diurnal slope without fabricating history
      const targetDiurnalFactor = getDiurnalDemandFactor(targetIst.hour, targetIst.minute, profileKey);
      const relativeSlope = Math.max(
        0.55,
        Math.min(1.65, targetDiurnalFactor / Math.max(0.1, originDiurnalFactor)),
      );
      const slopeWeight = Math.min(0.65, 0.2 + stepIndex * 0.07);
      const blendedMultiplier = (1 - slopeWeight) * 1 + slopeWeight * relativeSlope;
      predictedTotalVehicles = Math.max(0, Math.round(shortTermProjection * blendedMultiplier));
    }

    const shareSourceObs = matchingTimeOfDayObs.length > 0 ? matchingTimeOfDayObs : recentSlice;
    const categoryShares = computeCategorySharesFromObservations(
      shareSourceObs,
      vehicleCategories,
      profileKey,
      targetIst.hour,
    );
    const allocatedCategoryCounts = allocateIntegerCounts(predictedTotalVehicles, categoryShares);

    let aggregatePcu = 0;
    const categoryRows = [];

    for (const category of vehicleCategories) {
      const pcuFactor = Number(category.pcu_factor ?? category.pcuFactor);
      const catCount = allocatedCategoryCounts[category.code] ?? 0;
      const catPcu = Number((catCount * pcuFactor).toFixed(2));
      aggregatePcu += catPcu;

      const catCongestionIdx = Number(Math.min(9.9999, catPcu / intervalCapacityPcu).toFixed(4));
      const catBounds = computeConfidenceStats(
        catCount,
        recentTotals.map((t) => t * (categoryShares[category.code] ?? 0)),
        stepIndex,
        stepCount,
      );

      categoryRows.push({
        junction_id: junction.id,
        scenario_id: scenario.id,
        vehicle_category_id: category.id,
        target_interval_start: targetStart.toISOString(),
        target_interval_end: targetEnd.toISOString(),
        horizon_minutes: horizonMinutes,
        predicted_vehicle_count: catCount,
        predicted_pcu: catPcu,
        predicted_congestion_index: catCongestionIdx,
        predicted_congestion_level: classifyCongestionLevel(catCongestionIdx),
        confidence_lower: catBounds.confidenceLower,
        confidence_upper: catBounds.confidenceUpper,
        confidence_score: catBounds.confidenceScore,
        model_name: FORECAST_MODEL_NAME,
        model_version: FORECAST_MODEL_VERSION,
        forecast_generated_at: originDate.toISOString(),
        is_predicted: true,
        is_simulated_basis: true,
      });
    }

    aggregatePcu = Number(aggregatePcu.toFixed(2));
    const aggregateCongestionIdx = Number(
      Math.min(9.9999, aggregatePcu / intervalCapacityPcu).toFixed(4),
    );
    const aggregateBounds = computeConfidenceStats(
      predictedTotalVehicles,
      recentTotals,
      stepIndex,
      stepCount,
    );

    const aggregateRow = {
      junction_id: junction.id,
      scenario_id: scenario.id,
      vehicle_category_id: null,
      target_interval_start: targetStart.toISOString(),
      target_interval_end: targetEnd.toISOString(),
      horizon_minutes: horizonMinutes,
      predicted_vehicle_count: predictedTotalVehicles,
      predicted_pcu: aggregatePcu,
      predicted_congestion_index: aggregateCongestionIdx,
      predicted_congestion_level: classifyCongestionLevel(aggregateCongestionIdx),
      confidence_lower: aggregateBounds.confidenceLower,
      confidence_upper: aggregateBounds.confidenceUpper,
      confidence_score: aggregateBounds.confidenceScore,
      model_name: FORECAST_MODEL_NAME,
      model_version: FORECAST_MODEL_VERSION,
      forecast_generated_at: originDate.toISOString(),
      is_predicted: true,
      is_simulated_basis: true,
    };

    rows.push(aggregateRow, ...categoryRows);
  }

  return rows;
}

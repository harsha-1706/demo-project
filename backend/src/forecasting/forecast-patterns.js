import { getIstTimeComponents } from '../simulation/traffic-patterns.js';

/**
 * Computes an exponentially decayed weighted average over observations
 * ordered from most recent (index 0) to oldest.
 *
 * @param {number[]} valuesNewestFirst
 * @param {number} [decay]
 */
export function computeWeightedRecentAverage(valuesNewestFirst, decay = 0.72) {
  if (!Array.isArray(valuesNewestFirst) || valuesNewestFirst.length === 0) {
    return 0;
  }

  let weightedSum = 0;
  let totalWeight = 0;
  for (let i = 0; i < valuesNewestFirst.length; i += 1) {
    const val = Number(valuesNewestFirst[i] ?? 0);
    const weight = decay ** i;
    weightedSum += val * weight;
    totalWeight += weight;
  }

  return totalWeight > 0 ? weightedSum / totalWeight : 0;
}

/**
 * Computes a damped short-term linear trend delta per 15-minute step by comparing
 * the two most recent intervals against the two prior intervals.
 *
 * @param {number[]} valuesNewestFirst
 */
export function computeDampedTrendDelta(valuesNewestFirst) {
  if (!Array.isArray(valuesNewestFirst) || valuesNewestFirst.length < 4) {
    return 0;
  }

  const recentMean = (Number(valuesNewestFirst[0]) + Number(valuesNewestFirst[1])) / 2;
  const priorMean = (Number(valuesNewestFirst[2]) + Number(valuesNewestFirst[3])) / 2;
  const rawSlopePerStep = (recentMean - priorMean) / 2;

  // Dampen slope and clamp to +/-20% of recent mean so multi-step projections stay stable
  const maxStepDelta = Math.max(1, recentMean * 0.2);
  const damped = rawSlopePerStep * 0.45;
  return Math.max(-maxStepDelta, Math.min(maxStepDelta, damped));
}

/**
 * Finds prior historical observations matching the target interval's IST
 * time-of-day (exact hour+minute match, or within +/-15 minutes if sparse).
 *
 * @param {Array<Record<string, any>>} observations
 * @param {Date} targetStart
 */
export function findMatchingTimeOfDayObservations(observations, targetStart) {
  if (!Array.isArray(observations) || observations.length === 0) {
    return [];
  }

  const targetIst = getIstTimeComponents(targetStart);
  const targetMinutes = targetIst.hour * 60 + targetIst.minute;

  const exactMatches = observations.filter((obs) => {
    const obsIst = getIstTimeComponents(new Date(obs.interval_start));
    return obsIst.hour * 60 + obsIst.minute === targetMinutes;
  });

  if (exactMatches.length > 0) {
    return exactMatches;
  }

  return observations.filter((obs) => {
    const obsIst = getIstTimeComponents(new Date(obs.interval_start));
    const obsMinutes = obsIst.hour * 60 + obsIst.minute;
    const rawDiff = Math.abs(obsMinutes - targetMinutes);
    const circularDiff = Math.min(rawDiff, 1440 - rawDiff);
    return circularDiff <= 15;
  });
}

/**
 * Computes non-negative prediction bounds and confidence score decaying with horizon.
 */
export function computeConfidenceStats(predictedCount, recentValues, stepIndex, totalSteps) {
  const safePredicted = Math.max(0, Math.round(predictedCount));
  if (safePredicted === 0) {
    return {
      confidenceLower: 0,
      confidenceUpper: 0,
      confidenceScore: 0.75,
    };
  }

  const sampleSize = Array.isArray(recentValues) ? recentValues.length : 0;
  let stdDev = safePredicted * 0.08;
  if (sampleSize >= 2) {
    const mean = recentValues.reduce((sum, v) => sum + Number(v), 0) / sampleSize;
    const variance =
      recentValues.reduce((sum, v) => sum + (Number(v) - mean) ** 2, 0) / sampleSize;
    stdDev = Math.max(safePredicted * 0.05, Math.sqrt(variance) * 0.45);
  }

  const horizonSpreadFactor = 1 + stepIndex * 0.15;
  const halfWidth = Math.max(1, Math.round(stdDev * horizonSpreadFactor));
  const confidenceLower = Math.max(0, safePredicted - halfWidth);
  const confidenceUpper = Math.max(confidenceLower, safePredicted + halfWidth);

  const historyPenalty = sampleSize < 4 ? 0.08 : 0;
  const horizonDecay = totalSteps > 1 ? (stepIndex / Math.max(1, totalSteps)) * 0.18 : 0.02;
  const rawScore = Math.max(0.55, Math.min(0.92, 0.9 - horizonDecay - historyPenalty));

  return {
    confidenceLower,
    confidenceUpper,
    confidenceScore: Number(rawScore.toFixed(3)),
  };
}

/**
 * Computes MAE, RMSE, and zero-safe MAPE for matched forecast-observation pairs.
 *
 * @param {Array<{ actualVehicles: number, predictedVehicles: number, actualPcu: number, predictedPcu: number }>} pairs
 */
export function computeEvaluationMetrics(pairs) {
  if (!Array.isArray(pairs) || pairs.length === 0) {
    return {
      status: 'insufficient_data',
      matchedCount: 0,
      vehicleMetrics: {
        mae: null,
        rmse: null,
        mape: null,
        mapeSampleCount: 0,
      },
      pcuMetrics: {
        mae: null,
        rmse: null,
      },
      note: 'No matching actual observations were found for the selected forecast intervals.',
    };
  }

  const n = pairs.length;
  let sumAbsVeh = 0;
  let sumSqVeh = 0;
  let sumAbsPcu = 0;
  let sumSqPcu = 0;
  let sumPctErr = 0;
  let nonZeroActualCount = 0;

  for (const pair of pairs) {
    const errVeh = pair.predictedVehicles - pair.actualVehicles;
    const absVeh = Math.abs(errVeh);
    sumAbsVeh += absVeh;
    sumSqVeh += errVeh * errVeh;

    const errPcu = pair.predictedPcu - pair.actualPcu;
    sumAbsPcu += Math.abs(errPcu);
    sumSqPcu += errPcu * errPcu;

    if (pair.actualVehicles > 0) {
      sumPctErr += (absVeh / pair.actualVehicles) * 100;
      nonZeroActualCount += 1;
    }
  }

  const mape =
    nonZeroActualCount > 0 ? Number((sumPctErr / nonZeroActualCount).toFixed(2)) : null;

  return {
    status: 'evaluated',
    matchedCount: n,
    vehicleMetrics: {
      mae: Number((sumAbsVeh / n).toFixed(2)),
      rmse: Number(Math.sqrt(sumSqVeh / n).toFixed(2)),
      mape,
      mapeSampleCount: nonZeroActualCount,
    },
    pcuMetrics: {
      mae: Number((sumAbsPcu / n).toFixed(2)),
      rmse: Number(Math.sqrt(sumSqPcu / n).toFixed(2)),
    },
    note:
      nonZeroActualCount < n
        ? 'MAPE excludes intervals where actualVehicles = 0. Metrics evaluate a statistical baseline against synthetic demo data and do not prove real-world accuracy.'
        : 'Metrics evaluate a statistical baseline against synthetic demo data and do not prove real-world forecasting accuracy.',
  };
}

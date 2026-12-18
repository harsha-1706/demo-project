import { getIstTimeComponents } from '../simulation/traffic-patterns.js';

/**
 * Extracts IST temporal regime and weekend features for a target UTC interval.
 * Mirrors ml/features.py compute_temporal_features.
 *
 * @param {Date} targetStart
 */
export function computeTemporalFeatures(targetStart) {
  const { hour, minute, dayOfWeek } = getIstTimeComponents(targetStart);
  const hourDecimal = hour + minute / 60;

  return {
    is_morning_peak: hourDecimal >= 8.0 && hourDecimal <= 10.75 ? 1 : 0,
    is_evening_peak: hourDecimal >= 17.5 && hourDecimal <= 20.75 ? 1 : 0,
    is_night_offpeak: hourDecimal >= 22.0 || hourDecimal < 6.0 ? 1 : 0,
    is_weekend: dayOfWeek === 0 || dayOfWeek === 6 ? 1 : 0,
  };
}

/**
 * Extracts static junction capacity and geometry features.
 * Mirrors ml/features.py compute_junction_static_features.
 *
 * @param {Record<string, any>} junction
 */
export function computeJunctionStaticFeatures(junction) {
  const hourlyCapacityPcu = Number(junction.hourly_capacity_pcu ?? junction.hourlyCapacityPcu);
  const laneCount = Number(junction.lane_count ?? junction.laneCount ?? 4);
  const jType = String(junction.junction_type ?? junction.junctionType ?? 'signalized_4way');

  return {
    lane_count: laneCount,
    hourly_capacity_pcu: hourlyCapacityPcu,
    interval_capacity_pcu: hourlyCapacityPcu * 0.25,
    is_flyover_interchange: jType === 'flyover_interchange' ? 1 : 0,
    is_signalized_4way: jType === 'signalized_4way' ? 1 : 0,
    is_signalized_3way: jType === 'signalized_3way' ? 1 : 0,
    is_roundabout: jType === 'roundabout' ? 1 : 0,
  };
}

/**
 * Isolates the trailing contiguous segment of observations ordered oldest -> newest,
 * discarding observations prior to any gap larger than maxInternalGapMinutes so stale
 * measurements are not silently used as 15-minute lag features.
 *
 * @param {Array<Record<string, any>>} priorHistoryAsc
 * @param {number} [maxInternalGapMinutes]
 */
export function extractContiguousRecentSegment(priorHistoryAsc, maxInternalGapMinutes = 60) {
  if (!Array.isArray(priorHistoryAsc) || priorHistoryAsc.length === 0) {
    return [];
  }

  let cutIndex = 0;
  const maxGapMs = maxInternalGapMinutes * 60 * 1000;
  for (let i = priorHistoryAsc.length - 1; i >= 1; i -= 1) {
    const currStartMs = Date.parse(priorHistoryAsc[i].interval_start);
    const prevEndMs = Date.parse(priorHistoryAsc[i - 1].interval_end);
    if (
      !Number.isFinite(currStartMs) ||
      !Number.isFinite(prevEndMs) ||
      currStartMs - prevEndMs > maxGapMs
    ) {
      cutIndex = i;
      break;
    }
  }

  return priorHistoryAsc.slice(cutIndex);
}

/**
 * Extracts lag, weighted moving average, and momentum features strictly from
 * prior completed observations ordered oldest -> newest.
 * Mirrors ml/features.py compute_lag_features.
 *
 * @param {Array<Record<string, any>>} priorHistoryAsc
 * @param {Map<string, string>} categoryCodeById
 */
export function computeLagFeatures(priorHistoryAsc, categoryCodeById) {
  if (!Array.isArray(priorHistoryAsc) || priorHistoryAsc.length === 0) {
    throw new Error('At least 1 prior observation is required to engineer lag features.');
  }

  const contiguousHistory = extractContiguousRecentSegment(priorHistoryAsc);
  const effectiveHistory =
    contiguousHistory.length > 0
      ? contiguousHistory
      : [priorHistoryAsc[priorHistoryAsc.length - 1]];

  const totals = effectiveHistory.map((obs) => Number(obs.total_vehicles ?? 0));
  const len = totals.length;
  const lag1 = totals[len - 1];
  const lag2 = len >= 2 ? totals[len - 2] : lag1;
  const lag3 = len >= 3 ? totals[len - 3] : lag2;
  const lag4 = len >= 4 ? totals[len - 4] : lag3;

  const last4 = totals.slice(-4);
  const last8 = totals.slice(-8);
  const mean4 = last4.reduce((sum, v) => sum + v, 0) / last4.length;
  const var4 = last4.reduce((sum, v) => sum + (v - mean4) ** 2, 0) / last4.length;
  const std4 = Math.sqrt(var4);
  const mean8 = last8.reduce((sum, v) => sum + v, 0) / last8.length;

  let weightedSum = 0;
  let weightTotal = 0;
  for (let i = 0; i < last8.length; i += 1) {
    const val = last8[last8.length - 1 - i];
    const w = 0.72 ** i;
    weightedSum += val * w;
    weightTotal += w;
  }
  const wavg8 = weightTotal > 0 ? weightedSum / weightTotal : lag1;

  const recent2Mean = 0.5 * (lag1 + lag2);
  const prior2Mean = 0.5 * (lag3 + lag4);
  const slope2 = (recent2Mean - prior2Mean) / 2;
  const slopeLong = (mean4 - mean8) / 4;

  const latest = effectiveHistory[len - 1];
  const latestTotal = Math.max(1, Number(latest.total_vehicles ?? 0));

  const catCounts = { car: 0, two_wheeler: 0, bus: 0, lcv: 0, truck: 0 };
  if (latest.catCounts) {
    Object.assign(catCounts, latest.catCounts);
  } else if (Array.isArray(latest.observation_vehicle_counts)) {
    for (const row of latest.observation_vehicle_counts) {
      const code = categoryCodeById.get(row.vehicle_category_id);
      if (code && code in catCounts) {
        catCounts[code] = Number(row.vehicle_count ?? 0);
      }
    }
  }

  let straightShare = 0.52;
  if (typeof latest.straightShare === 'number') {
    straightShare = latest.straightShare;
  } else if (Array.isArray(latest.turning_movements) && latest.turning_movements.length > 0) {
    let totalTurns = 0;
    let straightTurns = 0;
    for (const tm of latest.turning_movements) {
      const cnt = Number(tm.vehicle_count ?? 0);
      totalTurns += cnt;
      if (tm.movement_type === 'straight') straightTurns += cnt;
    }
    if (totalTurns > 0) {
      straightShare = straightTurns / totalTurns;
    }
  }

  return {
    lag_1_vehicles: lag1,
    lag_2_vehicles: lag2,
    lag_3_vehicles: lag3,
    lag_4_vehicles: lag4,
    wavg_8_vehicles: wavg8,
    rolling_mean_4_vehicles: mean4,
    rolling_std_4_vehicles: std4,
    rolling_mean_8_vehicles: mean8,
    lag_delta_1_2: lag1 - lag2,
    slope_2_vehicles: slope2,
    slope_long_vehicles: slopeLong,
    delta_1_wavg: lag1 - wavg8,
    lag_1_congestion_index: Number(latest.congestion_index ?? 0),
    lag_1_car_share: catCounts.car / latestTotal,
    lag_1_two_wheeler_share: catCounts.two_wheeler / latestTotal,
    lag_1_heavy_share: (catCounts.bus + catCounts.lcv + catCounts.truck) / latestTotal,
    lag_1_straight_share: straightShare,
  };
}

/**
 * Builds an ordered feature vector matching the exported ML artifact's featureNames.
 *
 * @param {{ targetStart: Date, junction: Record<string, any>, priorHistoryAsc: Array<Record<string, any>>, categoryCodeById: Map<string, string>, featureNames: string[] }} params
 */
export function buildFeatureVector({
  targetStart,
  junction,
  priorHistoryAsc,
  categoryCodeById,
  featureNames,
}) {
  const featureMap = {
    ...computeTemporalFeatures(targetStart),
    ...computeJunctionStaticFeatures(junction),
    ...computeLagFeatures(priorHistoryAsc, categoryCodeById),
  };

  const cap = Math.max(1, featureMap.interval_capacity_pcu);
  featureMap.lag_1_load_factor = featureMap.lag_1_vehicles / cap;
  featureMap.wavg_8_load_factor = featureMap.wavg_8_vehicles / cap;
  featureMap.rolling_mean_4_load_factor = featureMap.rolling_mean_4_vehicles / cap;
  featureMap.slope_2_load_factor = featureMap.slope_2_vehicles / cap;

  return featureNames.map((name) => {
    const val = featureMap[name];
    return Number.isFinite(val) ? val : 0;
  });
}

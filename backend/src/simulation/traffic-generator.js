import { createAppError } from '../utils/errors.js';
import {
  allocateIntegerCounts,
  classifyCongestionLevel,
  createDeterministicRng,
  estimateAverageSpeedKmh,
  generateTurningMovements,
  getCategoryWeightsForHour,
  getDiurnalDemandFactor,
  getIstTimeComponents,
  resolveJunctionProfile,
} from './traffic-patterns.js';

/**
 * Generates one structured, deterministic simulated observation interval with
 * consistent vehicle category counts, database-backed PCU totals, congestion
 * metrics, and turning movements.
 */
export function generateIntervalObservation({
  junction,
  scenario,
  vehicleCategories,
  intervalStart,
  intervalMinutes,
}) {
  if (!Array.isArray(vehicleCategories) || vehicleCategories.length === 0) {
    throw createAppError(
      500,
      'MISSING_VEHICLE_CATEGORIES',
      'Vehicle categories are required to generate simulated observations.',
    );
  }

  const startMs = intervalStart.getTime();
  const endMs = startMs + intervalMinutes * 60 * 1000;
  const intervalEnd = new Date(endMs);

  const junctionCapacityHourlyPcu = Number(
    junction.hourly_capacity_pcu ?? junction.hourlyCapacityPcu,
  );
  const junctionType = junction.junction_type ?? junction.junctionType ?? 'signalized_4way';
  const intervalCapacityPcu = junctionCapacityHourlyPcu * (intervalMinutes / 60);

  const seed = scenario?.parameters?.seed ?? 20261217;
  const rng = createDeterministicRng(
    `${seed}:${scenario.code}:${junction.code}:${intervalStart.toISOString()}`,
  );

  const { hour: istHour, minute: istMinute } = getIstTimeComponents(intervalStart);
  const profileKey = resolveJunctionProfile(junction);
  const diurnalFactor = getDiurnalDemandFactor(istHour, istMinute, profileKey);
  const jitter = 0.92 + rng() * 0.16; // +/- 8% deterministic variation
  const targetPcu = Math.max(5, intervalCapacityPcu * diurnalFactor * jitter);

  const categoryWeights = getCategoryWeightsForHour(profileKey, istHour);

  // Convert target PCU into expected total vehicle count using weighted average PCU
  let weightedAvgPcu = 0;
  const weightMap = {};
  for (const category of vehicleCategories) {
    const pcuFactor = Number(category.pcu_factor ?? category.pcuFactor);
    if (!Number.isFinite(pcuFactor) || pcuFactor <= 0) {
      throw createAppError(
        500,
        'INVALID_VEHICLE_CATEGORY_PCU',
        `Invalid pcu_factor for category ${category.code}.`,
      );
    }
    const weight = categoryWeights[category.code] ?? 0.05;
    weightMap[category.code] = weight;
    weightedAvgPcu += weight * pcuFactor;
  }

  const totalVehicles = Math.max(1, Math.round(targetPcu / Math.max(0.25, weightedAvgPcu)));
  const allocatedCounts = allocateIntegerCounts(totalVehicles, weightMap);

  let computedTotalVehicles = 0;
  let computedTotalPcu = 0;
  const vehicleCounts = vehicleCategories.map((category) => {
    const pcuFactor = Number(category.pcu_factor ?? category.pcuFactor);
    const vehicleCount = allocatedCounts[category.code] ?? 0;
    const pcuEquivalent = Number((vehicleCount * pcuFactor).toFixed(2));
    computedTotalVehicles += vehicleCount;
    computedTotalPcu += pcuEquivalent;

    return {
      vehicle_category_id: category.id,
      vehicle_count: vehicleCount,
      pcu_equivalent: pcuEquivalent,
    };
  });

  computedTotalPcu = Number(computedTotalPcu.toFixed(2));
  const rawCongestionIndex = computedTotalPcu / intervalCapacityPcu;
  const congestionIndex = Number(Math.min(9.9999, rawCongestionIndex).toFixed(4));
  const congestionLevel = classifyCongestionLevel(congestionIndex);
  const avgSpeedKmh = estimateAverageSpeedKmh(congestionIndex, junctionType);
  const turningMovements = generateTurningMovements(computedTotalVehicles, junctionType, rng);

  return {
    junction_id: junction.id,
    scenario_id: scenario.id,
    data_source: 'simulated',
    is_simulated: true,
    interval_start: intervalStart.toISOString(),
    interval_end: intervalEnd.toISOString(),
    interval_minutes: intervalMinutes,
    total_vehicles: computedTotalVehicles,
    total_pcu: computedTotalPcu,
    avg_speed_kmh: avgSpeedKmh,
    congestion_index: congestionIndex,
    congestion_level: congestionLevel,
    vehicle_counts: vehicleCounts,
    turning_movements: turningMovements,
  };
}

/**
 * Generates an ordered batch of non-overlapping simulated intervals across
 * all supplied junctions for [startDate, startDate + intervalCount * intervalMinutes).
 */
export function generateObservationsForRun({
  scenario,
  junctions,
  vehicleCategories,
  startTimestamp,
  intervalCount,
  intervalMinutes,
}) {
  const startDate = new Date(startTimestamp);
  const batch = [];

  for (const junction of junctions) {
    for (let step = 0; step < intervalCount; step += 1) {
      const intervalStart = new Date(startDate.getTime() + step * intervalMinutes * 60 * 1000);
      batch.push(
        generateIntervalObservation({
          junction,
          scenario,
          vehicleCategories,
          intervalStart,
          intervalMinutes,
        }),
      );
    }
  }

  return batch;
}

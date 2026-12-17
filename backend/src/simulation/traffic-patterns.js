import { JUNCTION_DEMAND_PROFILES } from './demo-network.js';

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

export const PROFILE_CATEGORY_WEIGHTS = Object.freeze({
  major_commuter_hub: {
    car: 0.34,
    two_wheeler: 0.38,
    three_wheeler: 0.13,
    bus: 0.06,
    lcv: 0.04,
    truck: 0.03,
    bicycle: 0.02,
  },
  tech_corridor_peak: {
    car: 0.37,
    two_wheeler: 0.39,
    three_wheeler: 0.11,
    bus: 0.05,
    lcv: 0.04,
    truck: 0.02,
    bicycle: 0.02,
  },
  freight_mixed_arterial: {
    car: 0.22,
    two_wheeler: 0.3,
    three_wheeler: 0.1,
    bus: 0.06,
    lcv: 0.14,
    truck: 0.16,
    bicycle: 0.02,
  },
  urban_commercial: {
    car: 0.29,
    two_wheeler: 0.37,
    three_wheeler: 0.18,
    bus: 0.07,
    lcv: 0.05,
    truck: 0.02,
    bicycle: 0.02,
  },
  transit_commercial_heavy: {
    car: 0.2,
    two_wheeler: 0.33,
    three_wheeler: 0.23,
    bus: 0.12,
    lcv: 0.07,
    truck: 0.03,
    bicycle: 0.02,
  },
  neighborhood_mixed: {
    car: 0.24,
    two_wheeler: 0.44,
    three_wheeler: 0.18,
    bus: 0.04,
    lcv: 0.04,
    truck: 0.01,
    bicycle: 0.05,
  },
});

const TURNING_SHARES_BY_TYPE = Object.freeze({
  flyover_interchange: { straight: 0.6, left: 0.22, right: 0.18 },
  signalized_4way: { straight: 0.52, left: 0.25, right: 0.23 },
  signalized_3way: { straight: 0.46, left: 0.28, right: 0.26 },
  roundabout: { straight: 0.44, left: 0.3, right: 0.26 },
  other: { straight: 0.5, left: 0.25, right: 0.25 },
});

/**
 * Deterministic PRNG (FNV-1a seed hash + Mulberry32) for reproducible simulation runs.
 *
 * @param {string} seedText
 * @returns {() => number} Value in [0, 1)
 */
export function createDeterministicRng(seedText) {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let state = hash >>> 0;

  return function nextRandom() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Extracts IST (Asia/Kolkata, UTC+05:30) clock components from a UTC Date.
 *
 * @param {Date} utcDate
 */
export function getIstTimeComponents(utcDate) {
  const istDate = new Date(utcDate.getTime() + IST_OFFSET_MS);
  return {
    hour: istDate.getUTCHours(),
    minute: istDate.getUTCMinutes(),
    dayOfWeek: istDate.getUTCDay(),
  };
}

/**
 * Resolves the demand profile key for a junction record.
 *
 * @param {{ code?: string, junction_type?: string, junctionType?: string }} junction
 */
export function resolveJunctionProfile(junction) {
  if (junction?.code && JUNCTION_DEMAND_PROFILES[junction.code]) {
    return JUNCTION_DEMAND_PROFILES[junction.code];
  }
  const type = junction?.junction_type || junction?.junctionType;
  if (type === 'flyover_interchange') return 'major_commuter_hub';
  if (type === 'roundabout') return 'urban_commercial';
  return 'neighborhood_mixed';
}

/**
 * Returns a realistic diurnal demand multiplier (relative to interval PCU capacity)
 * for morning peak, midday, evening peak, and night off-peak windows in IST.
 *
 * @param {number} istHour
 * @param {number} istMinute
 * @param {string} profileKey
 */
export function getDiurnalDemandFactor(istHour, istMinute, profileKey) {
  const hourDecimal = istHour + istMinute / 60;

  let baseFactor;
  if (hourDecimal < 5.5) {
    baseFactor = 0.16;
  } else if (hourDecimal < 7.5) {
    baseFactor = 0.16 + ((hourDecimal - 5.5) / 2.0) * 0.44;
  } else if (hourDecimal < 10.75) {
    // Morning peak (08:00 - 10:45 IST)
    const peakProgress = (hourDecimal - 7.5) / 3.25;
    baseFactor = 0.6 + Math.sin(peakProgress * Math.PI) * 0.42;
  } else if (hourDecimal < 16.25) {
    // Midday moderate off-peak
    baseFactor = 0.5 + Math.sin(((hourDecimal - 10.75) / 5.5) * Math.PI) * 0.08;
  } else if (hourDecimal < 21.0) {
    // Evening peak (17:30 - 20:30 IST)
    const eveningProgress = (hourDecimal - 16.25) / 4.75;
    baseFactor = 0.54 + Math.sin(eveningProgress * Math.PI) * 0.52;
  } else if (hourDecimal < 22.5) {
    baseFactor = 0.54 - ((hourDecimal - 21.0) / 1.5) * 0.28;
  } else {
    baseFactor = 0.2;
  }

  // Profile-specific time shifts
  if (profileKey === 'freight_mixed_arterial' && (hourDecimal >= 22 || hourDecimal < 6)) {
    baseFactor += 0.16; // Higher off-peak commercial/freight movement
  } else if (profileKey === 'tech_corridor_peak' && hourDecimal >= 8.5 && hourDecimal <= 20.5) {
    baseFactor *= 1.06;
  } else if (profileKey === 'neighborhood_mixed') {
    baseFactor *= 0.85;
  }

  return Math.max(0.1, baseFactor);
}

/**
 * Returns normalized category weights adjusted slightly for time of day.
 *
 * @param {string} profileKey
 * @param {number} istHour
 */
export function getCategoryWeightsForHour(profileKey, istHour) {
  const base = { ...(PROFILE_CATEGORY_WEIGHTS[profileKey] || PROFILE_CATEGORY_WEIGHTS.neighborhood_mixed) };
  const isNight = istHour >= 22 || istHour < 6;

  if (isNight) {
    // Fewer bicycles and slightly higher freight/car share at night
    base.bicycle = Math.max(0.005, base.bicycle * 0.35);
    base.truck = base.truck * 1.45;
    base.lcv = base.lcv * 1.25;
  }

  const sum = Object.values(base).reduce((acc, w) => acc + w, 0);
  const normalized = {};
  for (const [key, value] of Object.entries(base)) {
    normalized[key] = value / sum;
  }
  return normalized;
}

/**
 * Allocates an exact non-negative integer total across keyed fractional weights
 * using largest-remainder rounding so the integer sum always equals totalCount.
 *
 * @param {number} totalCount
 * @param {Record<string, number>} weightsByKey
 * @returns {Record<string, number>}
 */
export function allocateIntegerCounts(totalCount, weightsByKey) {
  const keys = Object.keys(weightsByKey);
  if (keys.length === 0) return {};
  if (totalCount <= 0) {
    return Object.fromEntries(keys.map((k) => [k, 0]));
  }

  const weightSum = keys.reduce((acc, k) => acc + Math.max(0, weightsByKey[k] || 0), 0);
  if (weightSum <= 0) {
    return Object.fromEntries(keys.map((k, idx) => [k, idx === 0 ? totalCount : 0]));
  }

  const floors = {};
  const remainders = [];
  let allocated = 0;

  for (const key of keys) {
    const exact = (Math.max(0, weightsByKey[key] || 0) / weightSum) * totalCount;
    const floored = Math.floor(exact);
    floors[key] = floored;
    allocated += floored;
    remainders.push({ key, remainder: exact - floored });
  }

  remainders.sort((a, b) => b.remainder - a.remainder);
  let remaining = totalCount - allocated;
  for (let i = 0; i < remainders.length && remaining > 0; i += 1) {
    floors[remainders[i].key] += 1;
    remaining -= 1;
  }

  return floors;
}

/**
 * Maps congestion index (volume-to-capacity ratio) to database congestion_level tier.
 *
 * @param {number} congestionIndex
 * @returns {'low' | 'moderate' | 'high' | 'severe'}
 */
export function classifyCongestionLevel(congestionIndex) {
  if (congestionIndex < 0.5) return 'low';
  if (congestionIndex < 0.8) return 'moderate';
  if (congestionIndex < 1.0) return 'high';
  return 'severe';
}

/**
 * Estimates realistic average corridor speed (km/h) inversely related to congestion.
 *
 * @param {number} congestionIndex
 * @param {string} junctionType
 */
export function estimateAverageSpeedKmh(congestionIndex, junctionType) {
  const freeFlow = junctionType === 'flyover_interchange' ? 52 : 42;
  const minSpeed = 9;
  const clampedRatio = Math.min(1.35, Math.max(0, congestionIndex));
  const rawSpeed = freeFlow - clampedRatio * (freeFlow - minSpeed) * 0.82;
  return Number(Math.max(minSpeed, Math.min(freeFlow, rawSpeed)).toFixed(2));
}

/**
 * Generates coherent left, right, and straight counts summing strictly to totalVehicles.
 *
 * @param {number} totalVehicles
 * @param {string} junctionType
 * @param {() => number} rng
 */
export function generateTurningMovements(totalVehicles, junctionType, rng) {
  const baseShares = TURNING_SHARES_BY_TYPE[junctionType] || TURNING_SHARES_BY_TYPE.other;
  const jitterLeft = (rng() - 0.5) * 0.04;
  const jitterRight = (rng() - 0.5) * 0.04;

  const weights = {
    left: Math.max(0.1, baseShares.left + jitterLeft),
    right: Math.max(0.1, baseShares.right + jitterRight),
    straight: Math.max(0.25, baseShares.straight - jitterLeft - jitterRight),
  };

  const counts = allocateIntegerCounts(totalVehicles, weights);
  return [
    { movement_type: 'left', vehicle_count: counts.left },
    { movement_type: 'right', vehicle_count: counts.right },
    { movement_type: 'straight', vehicle_count: counts.straight },
  ];
}

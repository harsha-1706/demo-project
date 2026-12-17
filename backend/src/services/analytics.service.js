import {
  fetchCongestionAnalytics,
  fetchJunctionAnalytics,
  fetchOverviewAnalytics,
  fetchTrafficTrends,
  fetchTurningMovementsAnalytics,
  fetchVehicleDistribution,
} from '../repositories/analytics.repository.js';
import { findActiveJunctionById } from '../repositories/junction.repository.js';
import { classifyCongestionLevel } from '../simulation/traffic-patterns.js';
import { createAppError } from '../utils/errors.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_AGGREGATION_INTERVALS = new Set([15, 30, 60, 1440]);
const MAX_DATE_RANGE_MS = 31 * 24 * 60 * 60 * 1000;
const DEFAULT_TREND_LIMIT = 500;
const MAX_TREND_LIMIT = 1000;

function computePercentageShare(part, total) {
  if (!total || total <= 0) return 0;
  return Number(((Number(part) / Number(total)) * 100).toFixed(2));
}

function toNullableNumber(value) {
  return value === null || value === undefined ? null : Number(value);
}

function parseOptionalIsoTimestamp(rawValue, fieldName, errorCode) {
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    return null;
  }
  const str = String(rawValue).trim();
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) {
    throw createAppError(400, errorCode, `${fieldName} must be a valid ISO-8601 UTC timestamp.`);
  }
  return parsed;
}

function parseOptionalUuid(rawValue, fieldName, errorCode) {
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    return null;
  }
  const str = String(rawValue).trim();
  if (!UUID_REGEX.test(str)) {
    throw createAppError(400, errorCode, `${fieldName} must be a valid UUID.`);
  }
  return str;
}

export function parseAnalyticsFilters(query = {}, options = {}) {
  const {
    allowJunctionId = true,
    allowIntervalMinutes = false,
    allowLimit = false,
    maxLimit = MAX_TREND_LIMIT,
    defaultLimit = DEFAULT_TREND_LIMIT,
  } = options;

  const startDate = parseOptionalIsoTimestamp(query.start, 'start', 'INVALID_START_TIMESTAMP');
  const endDate = parseOptionalIsoTimestamp(query.end, 'end', 'INVALID_END_TIMESTAMP');

  if (startDate && endDate) {
    if (endDate <= startDate) {
      throw createAppError(400, 'INVALID_DATE_RANGE', 'end must be strictly after start.');
    }
    if (endDate.getTime() - startDate.getTime() > MAX_DATE_RANGE_MS) {
      throw createAppError(
        400,
        'DATE_RANGE_TOO_LARGE',
        'Requested date range cannot exceed 31 days.',
      );
    }
  }

  const scenarioId = parseOptionalUuid(query.scenarioId, 'scenarioId', 'INVALID_SCENARIO_ID');
  const junctionId = allowJunctionId
    ? parseOptionalUuid(query.junctionId, 'junctionId', 'INVALID_JUNCTION_ID')
    : null;

  let intervalMinutes = 60;
  if (allowIntervalMinutes && query.intervalMinutes !== undefined && String(query.intervalMinutes).trim() !== '') {
    const rawInterval = String(query.intervalMinutes).trim();
    if (!/^\d+$/.test(rawInterval)) {
      throw createAppError(
        400,
        'INVALID_INTERVAL_MINUTES',
        'intervalMinutes must be one of: 15, 30, 60, 1440.',
      );
    }
    intervalMinutes = Number(rawInterval);
    if (!ALLOWED_AGGREGATION_INTERVALS.has(intervalMinutes)) {
      throw createAppError(
        400,
        'INVALID_INTERVAL_MINUTES',
        'intervalMinutes must be one of: 15, 30, 60, 1440.',
      );
    }
  }

  let limit = Math.min(defaultLimit, maxLimit);
  if (allowLimit && query.limit !== undefined && String(query.limit).trim() !== '') {
    const rawLimit = String(query.limit).trim();
    if (!/^\d+$/.test(rawLimit)) {
      throw createAppError(
        400,
        'INVALID_LIMIT',
        `limit must be an integer between 1 and ${maxLimit}.`,
      );
    }
    limit = Number(rawLimit);
    if (limit < 1 || limit > maxLimit) {
      throw createAppError(
        400,
        'INVALID_LIMIT',
        `limit must be an integer between 1 and ${maxLimit}.`,
      );
    }
  }

  return {
    start: startDate ? startDate.toISOString() : null,
    end: endDate ? endDate.toISOString() : null,
    scenarioId,
    junctionId,
    intervalMinutes,
    limit,
  };
}

function formatCategoryDistribution(rawCategories = [], totalVehicles = 0) {
  return (Array.isArray(rawCategories) ? rawCategories : []).map((cat) => {
    const count = Number(cat.total_vehicles ?? 0);
    return {
      code: cat.code,
      name: cat.name,
      displayOrder: Number(cat.display_order),
      totalVehicles: count,
      percentageShare: computePercentageShare(count, totalVehicles),
      pcuContribution: Number(cat.pcu_contribution ?? 0),
    };
  });
}

function formatMovementBreakdown(leftCount, rightCount, straightCount, totalMovements) {
  const total = Number(totalMovements ?? 0);
  const left = Number(leftCount ?? 0);
  const right = Number(rightCount ?? 0);
  const straight = Number(straightCount ?? 0);

  return {
    totalMovements: total,
    left: {
      count: left,
      percentageShare: computePercentageShare(left, total),
    },
    right: {
      count: right,
      percentageShare: computePercentageShare(right, total),
    },
    straight: {
      count: straight,
      percentageShare: computePercentageShare(straight, total),
    },
  };
}

function mapIntervalSummary(row) {
  if (!row) return null;
  return {
    observationId: row.observation_id,
    ...(row.junction_id ? { junctionId: row.junction_id } : {}),
    ...(row.junction_code ? { junctionCode: row.junction_code } : {}),
    ...(row.junction_name ? { junctionName: row.junction_name } : {}),
    intervalStart: row.interval_start,
    intervalEnd: row.interval_end,
    totalVehicles: Number(row.total_vehicles),
    totalPcu: Number(row.total_pcu),
    congestionIndex: Number(row.congestion_index),
    congestionLevel: row.congestion_level,
    ...(row.avg_speed_kmh !== undefined ? { avgSpeedKmh: toNullableNumber(row.avg_speed_kmh) } : {}),
  };
}

function mapJunctionMetadata(row) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    corridor: row.corridor ?? null,
    city: row.city ?? null,
    latitude: toNullableNumber(row.latitude),
    longitude: toNullableNumber(row.longitude),
    junctionType: row.junction_type ?? null,
    laneCount: toNullableNumber(row.lane_count),
    hourlyCapacityPcu: toNullableNumber(row.hourly_capacity_pcu),
    isActive: Boolean(row.is_active),
  };
}

async function ensureOptionalActiveJunction(supabaseClient, junctionId) {
  if (!junctionId) return null;
  const junction = await findActiveJunctionById(supabaseClient, junctionId);
  if (!junction) {
    throw createAppError(404, 'JUNCTION_NOT_FOUND', 'Active junction not found.');
  }
  return junction;
}

/**
 * GET /api/v1/analytics/overview
 */
export async function getOverviewAnalytics(supabaseClient, query = {}) {
  const filters = parseAnalyticsFilters(query, { allowJunctionId: false });
  const raw = (await fetchOverviewAnalytics(supabaseClient, filters)) || {};

  const totalVehicles = Number(raw.total_vehicles ?? 0);
  const mostCongested = raw.most_congested_junction
    ? {
        junctionId: raw.most_congested_junction.junction_id,
        junctionCode: raw.most_congested_junction.junction_code,
        junctionName: raw.most_congested_junction.junction_name,
        corridor: raw.most_congested_junction.corridor ?? null,
        averageCongestionIndex: Number(raw.most_congested_junction.average_congestion_index),
        maxCongestionIndex: Number(raw.most_congested_junction.max_congestion_index),
        totalVehicles: Number(raw.most_congested_junction.total_vehicles),
        observationCount: Number(raw.most_congested_junction.observation_count),
      }
    : null;

  return {
    totalJunctions: Number(raw.total_junctions ?? 0),
    observedJunctionCount: Number(raw.observed_junction_count ?? 0),
    totalObservations: Number(raw.total_observations ?? 0),
    totalVehicles,
    totalPcu: Number(raw.total_pcu ?? 0),
    averageCongestionIndex: toNullableNumber(raw.average_congestion_index),
    peakTrafficInterval: mapIntervalSummary(raw.peak_traffic_interval),
    mostCongestedJunction: mostCongested,
    vehicleCategoryDistribution: formatCategoryDistribution(
      raw.vehicle_category_distribution,
      totalVehicles,
    ),
    datasetRange: {
      start: raw.dataset_start ?? null,
      end: raw.dataset_end ?? null,
    },
    isSimulated: true,
    dataSource: 'simulated',
  };
}

/**
 * GET /api/v1/analytics/junctions/:id
 */
export async function getJunctionAnalytics(supabaseClient, junctionIdParam, query = {}) {
  const junctionId = parseOptionalUuid(junctionIdParam, 'id', 'INVALID_ID');
  if (!junctionId) {
    throw createAppError(400, 'INVALID_ID', 'Invalid junction ID. Expected a valid UUID.');
  }

  const filters = parseAnalyticsFilters(query, { allowJunctionId: false });
  const junctionRow = await findActiveJunctionById(supabaseClient, junctionId);
  if (!junctionRow) {
    throw createAppError(404, 'JUNCTION_NOT_FOUND', 'Active junction not found.');
  }

  const raw =
    (await fetchJunctionAnalytics(supabaseClient, {
      junctionId,
      start: filters.start,
      end: filters.end,
      scenarioId: filters.scenarioId,
    })) || {};

  const totalVehicles = Number(raw.total_vehicles ?? 0);
  const tm = raw.turning_movements || {};

  return {
    junction: mapJunctionMetadata(junctionRow),
    observationCount: Number(raw.observation_count ?? 0),
    totalVehicles,
    totalPcu: Number(raw.total_pcu ?? 0),
    averageCongestionIndex: toNullableNumber(raw.average_congestion_index),
    averageSpeedKmh: toNullableNumber(raw.average_speed_kmh),
    highestTrafficInterval: mapIntervalSummary(raw.highest_traffic_interval),
    lowestTrafficInterval: mapIntervalSummary(raw.lowest_traffic_interval),
    vehicleCategoryDistribution: formatCategoryDistribution(
      raw.vehicle_category_distribution,
      totalVehicles,
    ),
    turningMovementDistribution: formatMovementBreakdown(
      tm.left_count,
      tm.right_count,
      tm.straight_count,
      tm.total_movements,
    ),
    datasetRange: {
      start: raw.dataset_start ?? null,
      end: raw.dataset_end ?? null,
    },
    isSimulated: true,
    dataSource: 'simulated',
  };
}

/**
 * GET /api/v1/analytics/traffic-trends
 */
export async function getTrafficTrendsAnalytics(supabaseClient, query = {}) {
  const filters = parseAnalyticsFilters(query, {
    allowJunctionId: true,
    allowIntervalMinutes: true,
    allowLimit: true,
  });

  await ensureOptionalActiveJunction(supabaseClient, filters.junctionId);

  const raw = (await fetchTrafficTrends(supabaseClient, filters)) || {};
  const minStoredInterval = toNullableNumber(raw.min_stored_interval_minutes);
  if (minStoredInterval !== null && filters.intervalMinutes < minStoredInterval) {
    throw createAppError(
      400,
      'UNSUPPORTED_AGGREGATION_INTERVAL',
      `Requested intervalMinutes (${filters.intervalMinutes}) is finer than stored observations (${minStoredInterval} minutes).`,
    );
  }

  const buckets = (Array.isArray(raw.buckets) ? raw.buckets : []).map((b) => ({
    bucketStart: b.bucket_start,
    bucketEnd: b.bucket_end,
    intervalMinutes: Number(b.interval_minutes),
    observationCount: Number(b.observation_count),
    junctionCount: Number(b.junction_count),
    totalVehicles: Number(b.total_vehicles),
    totalPcu: Number(b.total_pcu),
    averageCongestionIndex: Number(b.average_congestion_index),
    averageSpeedKmh: toNullableNumber(b.average_speed_kmh),
    vehicleCategoryTotals: {
      car: Number(b.vehicle_category_totals?.car ?? 0),
      two_wheeler: Number(b.vehicle_category_totals?.two_wheeler ?? 0),
      three_wheeler: Number(b.vehicle_category_totals?.three_wheeler ?? 0),
      bus: Number(b.vehicle_category_totals?.bus ?? 0),
      lcv: Number(b.vehicle_category_totals?.lcv ?? 0),
      truck: Number(b.vehicle_category_totals?.truck ?? 0),
      bicycle: Number(b.vehicle_category_totals?.bicycle ?? 0),
    },
  }));

  return {
    buckets,
    partialBucketsExcluded: Number(raw.partial_buckets_excluded ?? 0),
    intervalMinutes: filters.intervalMinutes,
    isSimulated: true,
    dataSource: 'simulated',
  };
}

/**
 * GET /api/v1/analytics/vehicle-distribution
 */
export async function getVehicleDistributionAnalytics(supabaseClient, query = {}) {
  const filters = parseAnalyticsFilters(query, { allowJunctionId: true });
  await ensureOptionalActiveJunction(supabaseClient, filters.junctionId);

  const raw = (await fetchVehicleDistribution(supabaseClient, filters)) || {};
  const totalVehicles = Number(raw.total_vehicles ?? 0);

  return {
    observationCount: Number(raw.observation_count ?? 0),
    totalVehicles,
    totalPcu: Number(raw.total_pcu ?? 0),
    observationPeriod: {
      start: raw.dataset_start ?? null,
      end: raw.dataset_end ?? null,
    },
    categories: formatCategoryDistribution(raw.categories, totalVehicles),
    isSimulated: true,
    dataSource: 'simulated',
  };
}

/**
 * GET /api/v1/analytics/congestion
 */
export async function getCongestionAnalytics(supabaseClient, query = {}) {
  const filters = parseAnalyticsFilters(query, {
    allowJunctionId: true,
    allowIntervalMinutes: true,
  });
  await ensureOptionalActiveJunction(supabaseClient, filters.junctionId);

  const raw = (await fetchCongestionAnalytics(supabaseClient, filters)) || {};
  const levelDist = raw.level_distribution || {};

  const mapJunctionSummary = (j) => {
    const avgIdx = Number(j.average_congestion_index);
    const maxIdx = Number(j.max_congestion_index);
    return {
      junctionId: j.junction_id,
      junctionCode: j.junction_code,
      junctionName: j.junction_name,
      corridor: j.corridor ?? null,
      observationCount: Number(j.observation_count),
      averageCongestionIndex: avgIdx,
      averageCongestionLevel: classifyCongestionLevel(avgIdx),
      maxCongestionIndex: maxIdx,
      peakCongestionLevel: classifyCongestionLevel(maxIdx),
      levelDistribution: {
        low: Number(j.low_count ?? 0),
        moderate: Number(j.moderate_count ?? 0),
        high: Number(j.high_count ?? 0),
        severe: Number(j.severe_count ?? 0),
      },
    };
  };

  return {
    summary: {
      observationCount: Number(raw.observation_count ?? 0),
      averageCongestionIndex: toNullableNumber(raw.average_congestion_index),
      maxCongestionIndex: toNullableNumber(raw.max_congestion_index),
      levelDistribution: {
        low: Number(levelDist.low ?? 0),
        moderate: Number(levelDist.moderate ?? 0),
        high: Number(levelDist.high ?? 0),
        severe: Number(levelDist.severe ?? 0),
      },
      mostCongestedJunction: raw.most_congested_junction
        ? mapJunctionSummary(raw.most_congested_junction)
        : null,
    },
    junctionSummaries: (Array.isArray(raw.junction_summaries) ? raw.junction_summaries : []).map(
      mapJunctionSummary,
    ),
    timeSeries: (Array.isArray(raw.time_series) ? raw.time_series : []).map((b) => {
      const avgIdx = Number(b.average_congestion_index);
      return {
        bucketStart: b.bucket_start,
        bucketEnd: b.bucket_end,
        observationCount: Number(b.observation_count),
        averageCongestionIndex: avgIdx,
        maxCongestionIndex: Number(b.max_congestion_index),
        dominantCongestionLevel: classifyCongestionLevel(avgIdx),
      };
    }),
    observationPeriod: {
      start: raw.dataset_start ?? null,
      end: raw.dataset_end ?? null,
    },
    isSimulated: true,
    dataSource: 'simulated',
  };
}

/**
 * GET /api/v1/analytics/turning-movements
 */
export async function getTurningMovementsAnalytics(supabaseClient, query = {}) {
  const filters = parseAnalyticsFilters(query, { allowJunctionId: true });
  await ensureOptionalActiveJunction(supabaseClient, filters.junctionId);

  const raw = (await fetchTurningMovementsAnalytics(supabaseClient, filters)) || {};

  return {
    observationCount: Number(raw.observation_count ?? 0),
    observationPeriod: {
      start: raw.dataset_start ?? null,
      end: raw.dataset_end ?? null,
    },
    totals: formatMovementBreakdown(
      raw.left_count,
      raw.right_count,
      raw.straight_count,
      raw.total_movements,
    ),
    byJunction: (Array.isArray(raw.by_junction) ? raw.by_junction : []).map((j) => ({
      junctionId: j.junction_id,
      junctionCode: j.junction_code,
      junctionName: j.junction_name,
      corridor: j.corridor ?? null,
      ...formatMovementBreakdown(
        j.left_count,
        j.right_count,
        j.straight_count,
        j.total_movements,
      ),
    })),
    isSimulated: true,
    dataSource: 'simulated',
  };
}

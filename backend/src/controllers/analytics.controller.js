import {
  getCongestionAnalytics,
  getJunctionAnalytics,
  getOverviewAnalytics,
  getTrafficTrendsAnalytics,
  getTurningMovementsAnalytics,
  getVehicleDistributionAnalytics,
} from '../services/analytics.service.js';

function buildMeta(extra = {}) {
  return {
    apiVersion: 'v1',
    isSimulated: true,
    dataSource: 'simulated',
    note: 'Analytics are aggregated from synthetic demo traffic observations and are not real Bengaluru measurements.',
    ...extra,
  };
}

/**
 * Creates controller handlers for /api/v1/analytics endpoints.
 *
 * @param {{ supabaseClient?: import('@supabase/supabase-js').SupabaseClient | null }} [dependencies]
 */
export function createAnalyticsController(dependencies = {}) {
  const { supabaseClient = null } = dependencies;

  async function overview(req, res, next) {
    try {
      const data = await getOverviewAnalytics(supabaseClient, req.query);
      res.status(200).json({ success: true, data, meta: buildMeta() });
    } catch (err) {
      next(err);
    }
  }

  async function junctionDetail(req, res, next) {
    try {
      const data = await getJunctionAnalytics(supabaseClient, req.params.id, req.query);
      res.status(200).json({ success: true, data, meta: buildMeta() });
    } catch (err) {
      next(err);
    }
  }

  async function trafficTrends(req, res, next) {
    try {
      const data = await getTrafficTrendsAnalytics(supabaseClient, req.query);
      res.status(200).json({
        success: true,
        data,
        meta: buildMeta({
          count: data.buckets.length,
          intervalMinutes: data.intervalMinutes,
          partialBucketsExcluded: data.partialBucketsExcluded,
        }),
      });
    } catch (err) {
      next(err);
    }
  }

  async function vehicleDistribution(req, res, next) {
    try {
      const data = await getVehicleDistributionAnalytics(supabaseClient, req.query);
      res.status(200).json({
        success: true,
        data,
        meta: buildMeta({ count: data.categories.length }),
      });
    } catch (err) {
      next(err);
    }
  }

  async function congestion(req, res, next) {
    try {
      const data = await getCongestionAnalytics(supabaseClient, req.query);
      res.status(200).json({
        success: true,
        data,
        meta: buildMeta({
          junctionCount: data.junctionSummaries.length,
          bucketCount: data.timeSeries.length,
        }),
      });
    } catch (err) {
      next(err);
    }
  }

  async function turningMovements(req, res, next) {
    try {
      const data = await getTurningMovementsAnalytics(supabaseClient, req.query);
      res.status(200).json({
        success: true,
        data,
        meta: buildMeta({ junctionCount: data.byJunction.length }),
      });
    } catch (err) {
      next(err);
    }
  }

  return {
    overview,
    junctionDetail,
    trafficTrends,
    vehicleDistribution,
    congestion,
    turningMovements,
  };
}

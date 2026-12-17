import { checkDatabaseHealth } from '../services/database-health.service.js';

/**
 * Creates health check controller handlers for /api/v1/health endpoints.
 *
 * @param {{ nodeEnv: string }} config
 * @param {{ supabaseClient?: import('@supabase/supabase-js').SupabaseClient | null }} [dependencies]
 */
export function createHealthController(config, dependencies = {}) {
  const { supabaseClient = null } = dependencies;

  function getHealth(_req, res) {
    res.status(200).json({
      success: true,
      service: 'trafficpulse-backend',
      status: 'ok',
      environment: config.nodeEnv,
      apiVersion: 'v1',
      database: {
        checked: false,
        note: 'Backend HTTP health check only; use GET /api/v1/health/database to verify Supabase connectivity.',
      },
      timestamp: new Date().toISOString(),
    });
  }

  async function getDatabaseHealth(_req, res, next) {
    try {
      const database = await checkDatabaseHealth(supabaseClient);
      res.status(200).json({
        success: true,
        service: 'trafficpulse-backend',
        status: 'ok',
        environment: config.nodeEnv,
        apiVersion: 'v1',
        database,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  }

  return {
    getHealth,
    getDatabaseHealth,
  };
}

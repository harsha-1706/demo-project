/**
 * Returns backend HTTP availability status for GET /api/v1/health.
 * Note: Phase 4.1 verifies Express backend availability only; database
 * connectivity checks are deferred to Phase 4.2.
 *
 * @param {{ nodeEnv: string }} config
 */
export function createHealthController(config) {
  return function getHealth(_req, res) {
    res.status(200).json({
      success: true,
      service: 'trafficpulse-backend',
      status: 'ok',
      environment: config.nodeEnv,
      apiVersion: 'v1',
      database: {
        checked: false,
        note: 'Backend HTTP health check only; Supabase connectivity verification is scheduled for Phase 4.2.',
      },
      timestamp: new Date().toISOString(),
    });
  };
}

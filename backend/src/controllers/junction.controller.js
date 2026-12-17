import { getJunctionById, listJunctions } from '../services/junction.service.js';

/**
 * Creates controller handlers for /api/v1/junctions.
 *
 * @param {{ supabaseClient?: import('@supabase/supabase-js').SupabaseClient | null }} [dependencies]
 */
export function createJunctionController(dependencies = {}) {
  const { supabaseClient = null } = dependencies;

  async function getJunctions(_req, res, next) {
    try {
      const junctions = await listJunctions(supabaseClient);
      res.status(200).json({
        success: true,
        data: junctions,
        meta: {
          count: junctions.length,
          apiVersion: 'v1',
        },
      });
    } catch (err) {
      next(err);
    }
  }

  async function getJunction(req, res, next) {
    try {
      const junction = await getJunctionById(supabaseClient, req.params.id);
      res.status(200).json({
        success: true,
        data: junction,
        meta: {
          apiVersion: 'v1',
        },
      });
    } catch (err) {
      next(err);
    }
  }

  return {
    getJunctions,
    getJunction,
  };
}

import {
  findActiveJunctionById,
  findActiveJunctions,
} from '../repositories/junction.repository.js';
import { createAppError } from '../utils/errors.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mapJunction(row) {
  if (!row || typeof row.id !== 'string' || typeof row.code !== 'string' || typeof row.name !== 'string') {
    throw createAppError(500, 'INVALID_DATA_SHAPE', 'Received invalid junction record.');
  }

  return {
    id: row.id,
    code: row.code,
    name: row.name,
    corridor: row.corridor ?? null,
    city: row.city ?? null,
    latitude: row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : null,
    longitude: row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : null,
    junctionType: row.junction_type ?? null,
    laneCount: row.lane_count !== null && row.lane_count !== undefined ? Number(row.lane_count) : null,
    hourlyCapacityPcu:
      row.hourly_capacity_pcu !== null && row.hourly_capacity_pcu !== undefined
        ? Number(row.hourly_capacity_pcu)
        : null,
    isActive: Boolean(row.is_active),
  };
}

/**
 * Returns all active traffic junctions formatted for REST responses.
 *
 * @param {import('@supabase/supabase-js').SupabaseClient | null} supabaseClient
 */
export async function listJunctions(supabaseClient) {
  const rows = await findActiveJunctions(supabaseClient);
  return rows.map(mapJunction);
}

/**
 * Validates a junction UUID and returns the active junction, or throws 400 / 404.
 *
 * @param {import('@supabase/supabase-js').SupabaseClient | null} supabaseClient
 * @param {string} id
 */
export async function getJunctionById(supabaseClient, id) {
  const normalizedId = typeof id === 'string' ? id.trim() : '';
  if (!UUID_REGEX.test(normalizedId)) {
    throw createAppError(400, 'INVALID_ID', 'Invalid junction ID. Expected a valid UUID.');
  }

  const row = await findActiveJunctionById(supabaseClient, normalizedId);
  if (!row) {
    throw createAppError(404, 'JUNCTION_NOT_FOUND', 'Active junction not found.');
  }

  return mapJunction(row);
}

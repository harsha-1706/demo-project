import { findActiveJunctions } from '../repositories/junction.repository.js';
import {
  ensureDefaultScenario,
  findActiveJunctionsByIds,
  findActiveScenarios,
  findDefaultScenario,
  findScenarioByCode,
  findScenarioById,
  insertSimulatedObservationsBatch,
  upsertDemoJunctions,
} from '../repositories/simulation.repository.js';
import { findAllVehicleCategories } from '../repositories/vehicle-category.repository.js';
import { DEMO_DEFAULT_SCENARIO, DEMO_JUNCTIONS } from '../simulation/demo-network.js';
import { generateObservationsForRun } from '../simulation/traffic-generator.js';
import { createAppError } from '../utils/errors.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_INTERVAL_MINUTES = new Set([5, 10, 15, 30, 60]);
const MAX_INTERVAL_COUNT = 96;
const MAX_JUNCTIONS_PER_RUN = 20;
const MAX_OBSERVATIONS_PER_RUN = 960;

function mapScenario(row) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    scenarioType: row.scenario_type,
    intervalMinutes: Number(row.interval_minutes),
    windowStart: row.window_start,
    windowEnd: row.window_end,
    parameters: row.parameters || {},
    isDefault: Boolean(row.is_default),
    isActive: Boolean(row.is_active),
    isSimulated: true,
  };
}

/**
 * Idempotently initializes the 10-junction demo network and default scenario.
 */
export async function initializeDemoNetworkAndScenario(supabaseClient) {
  const junctions = await upsertDemoJunctions(supabaseClient, DEMO_JUNCTIONS);
  const scenario = await ensureDefaultScenario(supabaseClient, DEMO_DEFAULT_SCENARIO);

  return {
    junctionCount: junctions.length,
    scenario: mapScenario(scenario),
    junctions: junctions.map((j) => ({ id: j.id, code: j.code, name: j.name })),
  };
}

/**
 * Lists active simulation scenarios.
 */
export async function listSimulationScenarios(supabaseClient) {
  const rows = await findActiveScenarios(supabaseClient);
  return rows.map(mapScenario);
}

function validateGenerationInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw createAppError(400, 'INVALID_REQUEST', 'Request body must be a JSON object.');
  }

  const { scenarioId, scenarioCode, junctionIds, startTimestamp, intervalCount, intervalMinutes } =
    input;

  if (scenarioId !== undefined && scenarioId !== null) {
    if (typeof scenarioId !== 'string' || !UUID_REGEX.test(scenarioId.trim())) {
      throw createAppError(400, 'INVALID_SCENARIO_ID', 'scenarioId must be a valid UUID.');
    }
  }

  if (scenarioCode !== undefined && scenarioCode !== null) {
    if (typeof scenarioCode !== 'string' || scenarioCode.trim().length === 0) {
      throw createAppError(
        400,
        'INVALID_SCENARIO_CODE',
        'scenarioCode must be a non-empty string.',
      );
    }
  }

  if (typeof startTimestamp !== 'string' || startTimestamp.trim().length === 0) {
    throw createAppError(
      400,
      'INVALID_START_TIMESTAMP',
      'startTimestamp is required and must be a valid ISO-8601 timestamp.',
    );
  }
  const parsedStart = new Date(startTimestamp);
  if (Number.isNaN(parsedStart.getTime())) {
    throw createAppError(
      400,
      'INVALID_START_TIMESTAMP',
      'startTimestamp must be a valid ISO-8601 timestamp.',
    );
  }

  if (
    typeof intervalCount !== 'number' ||
    !Number.isInteger(intervalCount) ||
    intervalCount < 1 ||
    intervalCount > MAX_INTERVAL_COUNT
  ) {
    throw createAppError(
      400,
      'INVALID_INTERVAL_COUNT',
      `intervalCount must be an integer between 1 and ${MAX_INTERVAL_COUNT}.`,
    );
  }

  if (intervalMinutes !== undefined && intervalMinutes !== null) {
    if (
      typeof intervalMinutes !== 'number' ||
      !Number.isInteger(intervalMinutes) ||
      !ALLOWED_INTERVAL_MINUTES.has(intervalMinutes)
    ) {
      throw createAppError(
        400,
        'INVALID_INTERVAL_MINUTES',
        'intervalMinutes must be one of: 5, 10, 15, 30, 60.',
      );
    }
  }

  let normalizedJunctionIds = null;
  if (junctionIds !== undefined && junctionIds !== null) {
    if (!Array.isArray(junctionIds) || junctionIds.length === 0) {
      throw createAppError(
        400,
        'INVALID_JUNCTION_IDS',
        'junctionIds must be a non-empty array of junction UUIDs.',
      );
    }
    if (junctionIds.length > MAX_JUNCTIONS_PER_RUN) {
      throw createAppError(
        400,
        'TOO_MANY_JUNCTIONS',
        `A single generation request supports at most ${MAX_JUNCTIONS_PER_RUN} junctions.`,
      );
    }
    const uniqueIds = new Set();
    for (const id of junctionIds) {
      if (typeof id !== 'string' || !UUID_REGEX.test(id.trim())) {
        throw createAppError(
          400,
          'INVALID_JUNCTION_IDS',
          'All junctionIds entries must be valid UUIDs.',
        );
      }
      uniqueIds.add(id.trim());
    }
    normalizedJunctionIds = Array.from(uniqueIds);
  }

  return {
    scenarioId: scenarioId ? scenarioId.trim() : null,
    scenarioCode: scenarioCode ? scenarioCode.trim() : null,
    junctionIds: normalizedJunctionIds,
    startTimestamp: parsedStart.toISOString(),
    intervalCount,
    intervalMinutes: intervalMinutes ?? null,
  };
}

/**
 * Generates and atomically persists structured simulated traffic observations.
 */
export async function generateSimulatedTraffic(supabaseClient, rawInput) {
  const params = validateGenerationInput(rawInput);

  let scenario = null;
  if (params.scenarioId) {
    scenario = await findScenarioById(supabaseClient, params.scenarioId);
  } else if (params.scenarioCode) {
    scenario = await findScenarioByCode(supabaseClient, params.scenarioCode);
  } else {
    scenario = await findDefaultScenario(supabaseClient);
  }

  if (!scenario) {
    throw createAppError(404, 'SCENARIO_NOT_FOUND', 'Active simulation scenario not found.');
  }

  const effectiveIntervalMinutes = params.intervalMinutes ?? Number(scenario.interval_minutes);
  if (effectiveIntervalMinutes !== Number(scenario.interval_minutes)) {
    throw createAppError(
      400,
      'INTERVAL_MISMATCH',
      `intervalMinutes (${effectiveIntervalMinutes}) must match the scenario's configured interval_minutes (${scenario.interval_minutes}).`,
    );
  }

  const junctions = params.junctionIds
    ? await findActiveJunctionsByIds(supabaseClient, params.junctionIds)
    : await findActiveJunctions(supabaseClient);

  if (params.junctionIds && junctions.length !== params.junctionIds.length) {
    throw createAppError(
      404,
      'JUNCTION_NOT_FOUND',
      'One or more requested active junctions were not found.',
    );
  }

  if (junctions.length === 0) {
    throw createAppError(
      400,
      'NO_ACTIVE_JUNCTIONS',
      'No active junctions are available. Initialize the demo junction network first.',
    );
  }

  if (junctions.length * params.intervalCount > MAX_OBSERVATIONS_PER_RUN) {
    throw createAppError(
      400,
      'GENERATION_LIMIT_EXCEEDED',
      `Requested batch (${junctions.length * params.intervalCount} observations) exceeds maximum ${MAX_OBSERVATIONS_PER_RUN} per request.`,
    );
  }

  const vehicleCategories = await findAllVehicleCategories(supabaseClient);
  if (vehicleCategories.length !== 7) {
    throw createAppError(
      500,
      'INVALID_VEHICLE_CATEGORIES',
      `Expected 7 seeded vehicle categories, found ${vehicleCategories.length}.`,
    );
  }

  const observations = generateObservationsForRun({
    scenario,
    junctions,
    vehicleCategories,
    startTimestamp: params.startTimestamp,
    intervalCount: params.intervalCount,
    intervalMinutes: effectiveIntervalMinutes,
  });

  const rpcSummary = await insertSimulatedObservationsBatch(supabaseClient, observations);
  const startDate = new Date(params.startTimestamp);
  const endDate = new Date(
    startDate.getTime() + params.intervalCount * effectiveIntervalMinutes * 60 * 1000,
  );

  return {
    isSimulated: true,
    dataSource: 'simulated',
    scenario: {
      id: scenario.id,
      code: scenario.code,
      name: scenario.name,
    },
    windowStart: startDate.toISOString(),
    windowEnd: endDate.toISOString(),
    intervalMinutes: effectiveIntervalMinutes,
    intervalCount: params.intervalCount,
    junctionCount: junctions.length,
    insertedObservations: Number(rpcSummary?.inserted_observations ?? observations.length),
    insertedVehicleCounts: Number(
      rpcSummary?.inserted_vehicle_counts ?? observations.length * vehicleCategories.length,
    ),
    insertedTurningMovements: Number(
      rpcSummary?.inserted_turning_movements ?? observations.length * 3,
    ),
  };
}

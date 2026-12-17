import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import { initializeDemoNetworkAndScenario } from '../src/services/simulation.service.js';
import { DEMO_DEFAULT_SCENARIO, DEMO_JUNCTIONS } from '../src/simulation/demo-network.js';
import {
  generateIntervalObservation,
  generateObservationsForRun,
} from '../src/simulation/traffic-generator.js';
import {
  allocateIntegerCounts,
  classifyCongestionLevel,
  getDiurnalDemandFactor,
} from '../src/simulation/traffic-patterns.js';

const MOCK_CATEGORIES = [
  { id: 'c1', code: 'car', name: 'Cars', pcu_factor: 1.0, display_order: 1 },
  { id: 'c2', code: 'two_wheeler', name: 'Two-wheelers', pcu_factor: 0.5, display_order: 2 },
  { id: 'c3', code: 'three_wheeler', name: 'Three-wheelers', pcu_factor: 0.8, display_order: 3 },
  { id: 'c4', code: 'bus', name: 'Buses', pcu_factor: 3.0, display_order: 4 },
  { id: 'c5', code: 'lcv', name: 'Light Commercial Vehicles (LCVs)', pcu_factor: 1.5, display_order: 5 },
  { id: 'c6', code: 'truck', name: 'Trucks', pcu_factor: 3.0, display_order: 6 },
  { id: 'c7', code: 'bicycle', name: 'Bicycles', pcu_factor: 0.25, display_order: 7 },
];

const MOCK_SCENARIO = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  code: 'tp-sim-weekday-typical-v1',
  name: 'TrafficPulse Typical Weekday Simulation (Demo)',
  description: 'Synthetic demo scenario',
  scenario_type: 'baseline',
  interval_minutes: 15,
  window_start: '2026-12-17T00:00:00.000Z',
  window_end: '2026-12-24T00:00:00.000Z',
  parameters: { seed: 20261217 },
  is_default: true,
  is_active: true,
};

const MOCK_JUNCTION_1 = {
  id: '11111111-1111-4111-8111-111111111111',
  code: 'TP-ORR-01',
  name: 'Silk Board Demo Interchange',
  corridor: 'South Ring Arterial (Demo)',
  city: 'TrafficPulse Demo (Bengaluru-Inspired)',
  latitude: 12.91765,
  longitude: 77.62382,
  junction_type: 'flyover_interchange',
  lane_count: 8,
  hourly_capacity_pcu: 4500,
  is_active: true,
};

let activeServer = null;

async function startServerWithMock(mockClient) {
  const config = loadEnv({ NODE_ENV: 'test' });
  const app = createApp(config, { supabaseClient: mockClient });
  await new Promise((resolve) => {
    activeServer = app.listen(0, '127.0.0.1', resolve);
  });
  const addr = activeServer.address();
  return `http://127.0.0.1:${addr.port}`;
}

afterEach(async () => {
  if (activeServer) {
    await new Promise((resolve) => activeServer.close(resolve));
    activeServer = null;
  }
});

function createSimulationMockClient({
  scenarios = [MOCK_SCENARIO],
  junctions = [MOCK_JUNCTION_1],
  categories = MOCK_CATEGORIES,
  existingDefaultScenario = null,
  rpcError = null,
  rpcSpy = null,
  upsertSpy = null,
} = {}) {
  return {
    from(tableName) {
      if (tableName === 'junctions') {
        return {
          upsert(rows, opts) {
            if (upsertSpy) upsertSpy({ tableName, rows, opts });
            return {
              select() {
                return {
                  order: async () => ({
                    data: rows.map((r, i) => ({
                      ...r,
                      id: `11111111-1111-4111-8111-${String(i + 1).padStart(12, '0')}`,
                    })),
                    error: null,
                  }),
                };
              },
            };
          },
          select() {
            let filterIds = null;
            const chain = {
              in(_col, vals) {
                filterIds = vals;
                return chain;
              },
              eq() {
                return chain;
              },
              order: async () => ({
                data: filterIds
                  ? junctions.filter((j) => filterIds.includes(j.id))
                  : junctions,
                error: null,
              }),
            };
            return chain;
          },
        };
      }

      if (tableName === 'simulation_scenarios') {
        return {
          select() {
            let eqCode = null;
            let eqId = null;
            let eqDefault = null;
            const chain = {
              eq(col, val) {
                if (col === 'code') eqCode = val;
                if (col === 'id') eqId = val;
                if (col === 'is_default') eqDefault = val;
                return chain;
              },
              order() {
                return chain;
              },
              async maybeSingle() {
                if (eqDefault) return { data: existingDefaultScenario || scenarios.find((s) => s.is_default) || null, error: null };
                if (eqCode) return { data: scenarios.find((s) => s.code === eqCode) || null, error: null };
                if (eqId) return { data: scenarios.find((s) => s.id === eqId) || null, error: null };
                return { data: null, error: null };
              },
              then(resolve) {
                return Promise.resolve({ data: scenarios, error: null }).then(resolve);
              },
            };
            return chain;
          },
          upsert(row, opts) {
            if (upsertSpy) upsertSpy({ tableName, rows: [row], opts });
            return {
              select() {
                return {
                  single: async () => ({
                    data: { ...row, id: MOCK_SCENARIO.id },
                    error: null,
                  }),
                };
              },
            };
          },
        };
      }

      if (tableName === 'vehicle_categories') {
        return {
          select() {
            return {
              order: async () => ({ data: categories, error: null }),
            };
          },
        };
      }

      throw new Error(`Unexpected table ${tableName}`);
    },
    async rpc(fnName, args) {
      if (rpcSpy) rpcSpy({ fnName, args });
      if (rpcError) return { data: null, error: rpcError };
      const obs = args.p_observations;
      return {
        data: {
          inserted_observations: obs.length,
          inserted_vehicle_counts: obs.reduce((s, o) => s + o.vehicle_counts.length, 0),
          inserted_turning_movements: obs.reduce((s, o) => s + o.turning_movements.length, 0),
        },
        error: null,
      };
    },
  };
}

describe('TrafficPulse traffic pattern & generator unit tests', () => {
  it('allocates exact non-negative integers summing to total', () => {
    const counts = allocateIntegerCounts(105, { a: 0.34, b: 0.38, c: 0.28 });
    assert.equal(counts.a + counts.b + counts.c, 105);
    assert.ok(counts.a >= 0 && counts.b >= 0 && counts.c >= 0);
  });

  it('models higher demand during IST morning/evening peaks than night off-peak', () => {
    const night = getDiurnalDemandFactor(3, 0, 'tech_corridor_peak');
    const midday = getDiurnalDemandFactor(13, 30, 'tech_corridor_peak');
    const morningPeak = getDiurnalDemandFactor(9, 15, 'tech_corridor_peak');
    const eveningPeak = getDiurnalDemandFactor(18, 30, 'tech_corridor_peak');

    assert.ok(morningPeak > midday);
    assert.ok(eveningPeak > midday);
    assert.ok(midday > night);
  });

  it('classifies congestion levels according to documented thresholds', () => {
    assert.equal(classifyCongestionLevel(0.25), 'low');
    assert.equal(classifyCongestionLevel(0.5), 'moderate');
    assert.equal(classifyCongestionLevel(0.8), 'high');
    assert.equal(classifyCongestionLevel(1.0), 'severe');
  });

  it('enforces category totals, DB PCU calculation, turning movements, and provenance', () => {
    const obs = generateIntervalObservation({
      junction: MOCK_JUNCTION_1,
      scenario: MOCK_SCENARIO,
      vehicleCategories: MOCK_CATEGORIES,
      intervalStart: new Date('2026-12-17T03:30:00.000Z'), // 09:00 IST
      intervalMinutes: 15,
    });

    assert.equal(obs.is_simulated, true);
    assert.equal(obs.data_source, 'simulated');
    assert.equal(obs.scenario_id, MOCK_SCENARIO.id);
    assert.equal(obs.junction_id, MOCK_JUNCTION_1.id);
    assert.equal(obs.interval_minutes, 15);
    assert.equal(
      Date.parse(obs.interval_end) - Date.parse(obs.interval_start),
      15 * 60 * 1000,
    );

    assert.equal(obs.vehicle_counts.length, 7);
    const catSum = obs.vehicle_counts.reduce((sum, c) => sum + c.vehicle_count, 0);
    const pcuSum = Number(
      obs.vehicle_counts.reduce((sum, c) => sum + c.pcu_equivalent, 0).toFixed(2),
    );
    assert.equal(catSum, obs.total_vehicles);
    assert.equal(pcuSum, obs.total_pcu);

    const expectedIntervalCap = MOCK_JUNCTION_1.hourly_capacity_pcu * (15 / 60);
    assert.equal(
      obs.congestion_index,
      Number((obs.total_pcu / expectedIntervalCap).toFixed(4)),
    );

    assert.equal(obs.turning_movements.length, 3);
    assert.deepEqual(
      obs.turning_movements.map((m) => m.movement_type).sort(),
      ['left', 'right', 'straight'],
    );
    const movementSum = obs.turning_movements.reduce((sum, m) => sum + m.vehicle_count, 0);
    assert.equal(movementSum, obs.total_vehicles);
  });

  it('produces non-overlapping adjacent intervals and deterministic results', () => {
    const runA = generateObservationsForRun({
      scenario: MOCK_SCENARIO,
      junctions: [MOCK_JUNCTION_1],
      vehicleCategories: MOCK_CATEGORIES,
      startTimestamp: '2026-12-17T00:00:00.000Z',
      intervalCount: 4,
      intervalMinutes: 15,
    });
    const runB = generateObservationsForRun({
      scenario: MOCK_SCENARIO,
      junctions: [MOCK_JUNCTION_1],
      vehicleCategories: MOCK_CATEGORIES,
      startTimestamp: '2026-12-17T00:00:00.000Z',
      intervalCount: 4,
      intervalMinutes: 15,
    });

    assert.deepEqual(runA, runB);
    for (let i = 1; i < runA.length; i += 1) {
      assert.equal(runA[i].interval_start, runA[i - 1].interval_end);
    }
  });
});

describe('Demo network and scenario initialization', () => {
  it('upserts 10 demo junctions without internal demandProfile field and avoids duplicate default scenario', async () => {
    const upserts = [];
    const client = createSimulationMockClient({
      scenarios: [],
      existingDefaultScenario: { ...MOCK_SCENARIO, code: 'other-default', is_default: true },
      upsertSpy: (entry) => upserts.push(entry),
    });

    const summary = await initializeDemoNetworkAndScenario(client);

    assert.equal(DEMO_JUNCTIONS.length, 10);
    assert.equal(summary.junctionCount, 10);

    const junctionUpsert = upserts.find((u) => u.tableName === 'junctions');
    assert.equal(junctionUpsert.opts.onConflict, 'code');
    assert.equal(junctionUpsert.rows.every((r) => !('demandProfile' in r)), true);

    const scenarioUpsert = upserts.find((u) => u.tableName === 'simulation_scenarios');
    assert.equal(scenarioUpsert.rows[0].code, DEMO_DEFAULT_SCENARIO.code);
    assert.equal(scenarioUpsert.rows[0].is_default, false);
  });
});

describe('Simulation REST API endpoints', () => {
  it('lists active simulation scenarios on GET /api/v1/simulation/scenarios', async () => {
    const baseUrl = await startServerWithMock(createSimulationMockClient());
    const res = await fetch(`${baseUrl}/api/v1/simulation/scenarios`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.meta.count, 1);
    assert.equal(body.meta.isSimulated, true);
    assert.equal(body.data[0].code, MOCK_SCENARIO.code);
  });

  it('generates and atomically persists observations via RPC on POST /api/v1/simulation/generate', async () => {
    let rpcCall = null;
    const baseUrl = await startServerWithMock(
      createSimulationMockClient({
        rpcSpy: (call) => {
          rpcCall = call;
        },
      }),
    );

    const res = await fetch(`${baseUrl}/api/v1/simulation/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        startTimestamp: '2026-12-17T00:00:00.000Z',
        intervalCount: 4,
      }),
    });
    const body = await res.json();

    assert.equal(res.status, 201);
    assert.equal(rpcCall.fnName, 'insert_simulated_observations_batch');
    assert.equal(rpcCall.args.p_observations.length, 4);
    assert.equal(body.success, true);
    assert.equal(body.data.isSimulated, true);
    assert.equal(body.data.dataSource, 'simulated');
    assert.equal(body.data.insertedObservations, 4);
    assert.equal(body.data.insertedVehicleCounts, 28);
    assert.equal(body.data.insertedTurningMovements, 12);
    assert.equal(body.meta.isSimulated, true);
  });

  it('returns 400 for invalid generation parameters and oversized batches', async () => {
    const baseUrl = await startServerWithMock(createSimulationMockClient());

    const invalidDateRes = await fetch(`${baseUrl}/api/v1/simulation/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ startTimestamp: 'not-a-date', intervalCount: 4 }),
    });
    assert.equal(invalidDateRes.status, 400);

    const oversizedRes = await fetch(`${baseUrl}/api/v1/simulation/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ startTimestamp: '2026-12-17T00:00:00.000Z', intervalCount: 97 }),
    });
    assert.equal(oversizedRes.status, 400);

    const mismatchIntervalRes = await fetch(`${baseUrl}/api/v1/simulation/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        startTimestamp: '2026-12-17T00:00:00.000Z',
        intervalCount: 4,
        intervalMinutes: 60,
      }),
    });
    assert.equal(mismatchIntervalRes.status, 400);
  });

  it('returns 409 Conflict when duplicate intervals are detected by PostgreSQL unique constraint', async () => {
    const baseUrl = await startServerWithMock(
      createSimulationMockClient({
        rpcError: { code: '23505', message: 'duplicate key value violates unique constraint' },
      }),
    );

    const res = await fetch(`${baseUrl}/api/v1/simulation/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        startTimestamp: '2026-12-17T00:00:00.000Z',
        intervalCount: 2,
      }),
    });
    const body = await res.json();

    assert.equal(res.status, 409);
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'DUPLICATE_RECORD');
  });

  it('returns sanitized 503 error when atomic RPC fails unexpectedly', async () => {
    const baseUrl = await startServerWithMock(
      createSimulationMockClient({
        rpcError: { code: 'XX000', message: 'secret postgres failure detail' },
      }),
    );

    const res = await fetch(`${baseUrl}/api/v1/simulation/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        startTimestamp: '2026-12-17T00:00:00.000Z',
        intervalCount: 2,
      }),
    });
    const raw = await res.text();
    const body = JSON.parse(raw);

    assert.equal(res.status, 503);
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'DATABASE_UNREACHABLE');
    assert.equal(raw.includes('secret postgres'), false);
  });
});

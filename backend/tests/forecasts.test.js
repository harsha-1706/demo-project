import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import {
  FORECAST_MODEL_NAME,
  FORECAST_MODEL_VERSION,
  generateJunctionForecastRows,
} from '../src/forecasting/forecast-engine.js';
import { computeEvaluationMetrics } from '../src/forecasting/forecast-patterns.js';

const JUNCTION_ID = '11111111-1111-4111-8111-111111111111';
const SCENARIO_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const FORECAST_ID = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
const MISSING_ID = '99999999-9999-4999-8999-999999999999';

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
  id: SCENARIO_ID,
  code: 'tp-sim-weekday-typical-v1',
  name: 'TrafficPulse Typical Weekday Simulation (Demo)',
  scenario_type: 'baseline',
  interval_minutes: 15,
  is_default: true,
  is_active: true,
};

const MOCK_JUNCTION = {
  id: JUNCTION_ID,
  code: 'TP-ORR-01',
  name: 'Silk Board Demo Interchange',
  corridor: 'South Ring Arterial (Demo)',
  junction_type: 'flyover_interchange',
  lane_count: 8,
  hourly_capacity_pcu: 4500,
  is_active: true,
};

function buildHistoricalObs(totals = [360, 380, 400, 420], endIso = '2026-12-17T12:00:00.000Z') {
  const endMs = Date.parse(endIso);
  return totals.map((total, idx) => {
    const stepFromEnd = totals.length - idx;
    const intervalStart = new Date(endMs - stepFromEnd * 15 * 60 * 1000);
    const intervalEnd = new Date(intervalStart.getTime() + 15 * 60 * 1000);
    return {
      id: `obs-${idx}`,
      junction_id: JUNCTION_ID,
      scenario_id: SCENARIO_ID,
      interval_start: intervalStart.toISOString(),
      interval_end: intervalEnd.toISOString(),
      interval_minutes: 15,
      total_vehicles: total,
      total_pcu: total,
      congestion_index: Number((total / 1125).toFixed(4)),
      congestion_level: total / 1125 >= 0.5 ? 'moderate' : 'low',
      observation_vehicle_counts: [
        { vehicle_category_id: 'c1', vehicle_count: Math.round(total * 0.4), pcu_equivalent: total * 0.4 },
        { vehicle_category_id: 'c2', vehicle_count: Math.round(total * 0.4), pcu_equivalent: total * 0.2 },
        { vehicle_category_id: 'c3', vehicle_count: Math.round(total * 0.1), pcu_equivalent: total * 0.08 },
        { vehicle_category_id: 'c4', vehicle_count: Math.round(total * 0.05), pcu_equivalent: total * 0.15 },
        { vehicle_category_id: 'c5', vehicle_count: Math.round(total * 0.03), pcu_equivalent: total * 0.045 },
        { vehicle_category_id: 'c6', vehicle_count: Math.round(total * 0.01), pcu_equivalent: total * 0.03 },
        { vehicle_category_id: 'c7', vehicle_count: Math.round(total * 0.01), pcu_equivalent: total * 0.0025 },
      ],
    };
  });
}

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

function createForecastMockClient({
  junctionFound = true,
  scenarioFound = true,
  historicalObs = buildHistoricalObs(),
  storedForecasts = [],
  actualObsForCompare = [],
  rpcError = null,
  rpcSpy = null,
} = {}) {
  const aggForecast = {
    id: FORECAST_ID,
    junction_id: JUNCTION_ID,
    scenario_id: SCENARIO_ID,
    vehicle_category_id: null,
    target_interval_start: '2026-12-17T12:00:00.000Z',
    target_interval_end: '2026-12-17T12:15:00.000Z',
    horizon_minutes: 30,
    predicted_vehicle_count: 440,
    predicted_pcu: 418.5,
    predicted_congestion_index: 0.372,
    predicted_congestion_level: 'low',
    confidence_lower: 396,
    confidence_upper: 484,
    confidence_score: 0.88,
    model_name: FORECAST_MODEL_NAME,
    model_version: FORECAST_MODEL_VERSION,
    forecast_generated_at: '2026-12-17T12:00:00.000Z',
    is_predicted: true,
    is_simulated_basis: true,
    junctions: MOCK_JUNCTION,
    vehicle_categories: null,
  };

  const forecastsList = storedForecasts.length > 0 ? storedForecasts : [aggForecast];

  return {
    from(tableName) {
      if (tableName === 'simulation_scenarios') {
        return {
          select() {
            const chain = {
              eq() {
                return chain;
              },
              async maybeSingle() {
                return { data: scenarioFound ? MOCK_SCENARIO : null, error: null };
              },
            };
            return chain;
          },
        };
      }

      if (tableName === 'junctions') {
        return {
          select() {
            const chain = {
              in() {
                return chain;
              },
              eq() {
                return chain;
              },
              async maybeSingle() {
                return { data: junctionFound ? MOCK_JUNCTION : null, error: null };
              },
              order: async () => ({
                data: junctionFound ? [MOCK_JUNCTION] : [],
                error: null,
              }),
            };
            return chain;
          },
        };
      }

      if (tableName === 'vehicle_categories') {
        return {
          select() {
            return {
              order: async () => ({ data: MOCK_CATEGORIES, error: null }),
            };
          },
        };
      }

      if (tableName === 'traffic_observations') {
        return {
          select(cols) {
            const chain = {
              in() {
                return chain;
              },
              eq() {
                return chain;
              },
              lte() {
                return chain;
              },
              gte() {
                return chain;
              },
              order() {
                return chain;
              },
              async limit() {
                if (cols.includes('observation_vehicle_counts')) {
                  return { data: historicalObs, error: null };
                }
                return { data: actualObsForCompare, error: null };
              },
            };
            return chain;
          },
        };
      }

      if (tableName === 'traffic_forecasts') {
        return {
          select() {
            let filterCategoryNotNull = false;
            let eqId = null;
            let eqModelName = null;
            const chain = {
              is() {
                return chain;
              },
              not(_col, op) {
                if (op === 'is') filterCategoryNotNull = true;
                return chain;
              },
              in() {
                return chain;
              },
              eq(col, val) {
                if (col === 'id') eqId = val;
                if (col === 'model_name') eqModelName = val;
                return chain;
              },
              gte() {
                return chain;
              },
              lte() {
                return chain;
              },
              order() {
                return chain;
              },
              async maybeSingle() {
                const match = forecastsList.find((f) => f.id === eqId) || null;
                return { data: match, error: null };
              },
              async limit() {
                if (filterCategoryNotNull) {
                  return { data: [], error: null };
                }
                const filtered = forecastsList.filter(
                  (f) =>
                    !f.vehicle_category_id &&
                    (!eqModelName || f.model_name === eqModelName),
                );
                return { data: filtered, error: null };
              },
            };
            return chain;
          },
        };
      }

      throw new Error(`Unexpected table: ${tableName}`);
    },
    async rpc(fnName, args) {
      if (rpcSpy) rpcSpy({ fnName, args });
      if (rpcError) return { data: null, error: rpcError };
      return {
        data: { inserted_forecasts: args.p_forecasts.length },
        error: null,
      };
    },
  };
}

describe('Forecast Engine Unit Tests', () => {
  it('generates aggregate and 7 category forecasts with consistent PCU, congestion, and provenance', () => {
    const rows = generateJunctionForecastRows({
      junction: MOCK_JUNCTION,
      scenario: MOCK_SCENARIO,
      vehicleCategories: MOCK_CATEGORIES,
      historicalObservations: buildHistoricalObs([320, 350, 390, 420]),
      startTimestamp: '2026-12-17T12:00:00.000Z',
      horizonMinutes: 60,
      intervalMinutes: 15,
    });

    // 4 intervals * (1 aggregate + 7 categories) = 32 rows
    assert.equal(rows.length, 32);

    const aggRows = rows.filter((r) => r.vehicle_category_id === null);
    assert.equal(aggRows.length, 4);

    for (const agg of aggRows) {
      assert.equal(agg.is_predicted, true);
      assert.equal(agg.is_simulated_basis, true);
      assert.equal(agg.horizon_minutes, 60);
      assert.equal(agg.scenario_id, SCENARIO_ID);
      assert.ok(Date.parse(agg.target_interval_start) >= Date.parse(agg.forecast_generated_at));
      assert.ok(agg.confidence_upper >= agg.confidence_lower);

      const siblings = rows.filter(
        (r) =>
          r.vehicle_category_id !== null &&
          r.target_interval_start === agg.target_interval_start,
      );
      assert.equal(siblings.length, 7);

      const catSum = siblings.reduce((s, c) => s + c.predicted_vehicle_count, 0);
      const pcuSum = Number(siblings.reduce((s, c) => s + c.predicted_pcu, 0).toFixed(2));
      assert.equal(catSum, agg.predicted_vehicle_count);
      assert.equal(pcuSum, agg.predicted_pcu);
    }
  });

  it('throws 400 INSUFFICIENT_HISTORICAL_DATA when no prior observations exist', () => {
    assert.throws(
      () =>
        generateJunctionForecastRows({
          junction: MOCK_JUNCTION,
          scenario: MOCK_SCENARIO,
          vehicleCategories: MOCK_CATEGORIES,
          historicalObservations: [],
          startTimestamp: '2026-12-17T12:00:00.000Z',
          horizonMinutes: 30,
        }),
      (err) => err.statusCode === 400 && err.code === 'INSUFFICIENT_HISTORICAL_DATA',
    );
  });

  it('handles zero-traffic historical observations safely without NaN', () => {
    const rows = generateJunctionForecastRows({
      junction: MOCK_JUNCTION,
      scenario: MOCK_SCENARIO,
      vehicleCategories: MOCK_CATEGORIES,
      historicalObservations: buildHistoricalObs([0, 0, 0, 0]),
      startTimestamp: '2026-12-17T12:00:00.000Z',
      horizonMinutes: 15,
    });

    const agg = rows.find((r) => r.vehicle_category_id === null);
    assert.equal(agg.predicted_vehicle_count, 0);
    assert.equal(agg.predicted_pcu, 0);
    assert.equal(agg.predicted_congestion_index, 0);
    assert.equal(agg.predicted_congestion_level, 'low');
    assert.equal(agg.confidence_lower, 0);
    assert.equal(agg.confidence_upper, 0);
  });

  it('computes MAE, RMSE, and zero-safe MAPE accurately', () => {
    const emptyEval = computeEvaluationMetrics([]);
    assert.equal(emptyEval.status, 'insufficient_data');
    assert.equal(emptyEval.vehicleMetrics.mae, null);

    const metrics = computeEvaluationMetrics([
      { actualVehicles: 100, predictedVehicles: 110, actualPcu: 100, predictedPcu: 110 },
      { actualVehicles: 0, predictedVehicles: 10, actualPcu: 0, predictedPcu: 10 },
    ]);
    assert.equal(metrics.status, 'evaluated');
    assert.equal(metrics.matchedCount, 2);
    assert.equal(metrics.vehicleMetrics.mae, 10);
    assert.equal(metrics.vehicleMetrics.rmse, 10);
    assert.equal(metrics.vehicleMetrics.mape, 10);
    assert.equal(metrics.vehicleMetrics.mapeSampleCount, 1);
  });
});

describe('Forecast REST APIs', () => {
  it('generates and atomically stores forecasts on POST /api/v1/forecasts/generate', async () => {
    let rpcCall = null;
    const baseUrl = await startServerWithMock(
      createForecastMockClient({
        rpcSpy: (c) => {
          rpcCall = c;
        },
      }),
    );

    const res = await fetch(`${baseUrl}/api/v1/forecasts/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        startTimestamp: '2026-12-17T12:00:00.000Z',
        horizonMinutes: 60,
      }),
    });
    const body = await res.json();

    assert.equal(res.status, 201);
    assert.equal(rpcCall.fnName, 'insert_forecasts_batch');
    assert.equal(rpcCall.args.p_forecasts.length, 32);
    assert.equal(body.data.insertedForecasts, 32);
    assert.equal(body.data.aggregateForecastCount, 4);
    assert.equal(body.data.categoryForecastCount, 28);
    assert.equal(body.data.isPredicted, true);
    assert.equal(body.data.isSimulatedBasis, true);
  });

  it('rejects unsupported horizons, invalid timestamps, and duplicate forecast windows', async () => {
    const baseUrl = await startServerWithMock(
      createForecastMockClient({
        rpcError: { code: '23505', message: 'duplicate key' },
      }),
    );

    const badHorizon = await fetch(`${baseUrl}/api/v1/forecasts/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ startTimestamp: '2026-12-17T12:00:00.000Z', horizonMinutes: 45 }),
    });
    assert.equal(badHorizon.status, 400);

    const badTimestamp = await fetch(`${baseUrl}/api/v1/forecasts/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ startTimestamp: 'bad-date', horizonMinutes: 30 }),
    });
    assert.equal(badTimestamp.status, 400);

    const dupRes = await fetch(`${baseUrl}/api/v1/forecasts/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ startTimestamp: '2026-12-17T12:00:00.000Z', horizonMinutes: 30 }),
    });
    assert.equal(dupRes.status, 409);
  });

  it('handles sanitized 503 error on forecast RPC failure', async () => {
    const baseUrl = await startServerWithMock(
      createForecastMockClient({
        rpcError: { code: 'XX000', message: 'secret postgres failure' },
      }),
    );

    const res = await fetch(`${baseUrl}/api/v1/forecasts/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ startTimestamp: '2026-12-17T12:00:00.000Z', horizonMinutes: 15 }),
    });
    const raw = await res.text();
    const body = JSON.parse(raw);

    assert.equal(res.status, 503);
    assert.equal(body.error.code, 'DATABASE_UNREACHABLE');
    assert.equal(raw.includes('secret postgres'), false);
  });

  it('supports GET /api/v1/forecasts, /:id, /junctions/:id, and /compare', async () => {
    const baseUrl = await startServerWithMock(
      createForecastMockClient({
        actualObsForCompare: [
          {
            id: 'obs-match-1',
            junction_id: JUNCTION_ID,
            scenario_id: SCENARIO_ID,
            interval_start: '2026-12-17T12:00:00.000Z',
            interval_end: '2026-12-17T12:15:00.000Z',
            total_vehicles: 400,
            total_pcu: 380,
            congestion_index: 0.3378,
            congestion_level: 'low',
          },
        ],
      }),
    );

    const listRes = await fetch(`${baseUrl}/api/v1/forecasts?horizonMinutes=30`);
    const listBody = await listRes.json();
    assert.equal(listRes.status, 200);
    assert.equal(listBody.data.length, 1);
    assert.equal(listBody.data[0].isPredicted, true);

    const oneRes = await fetch(`${baseUrl}/api/v1/forecasts/${FORECAST_ID}`);
    assert.equal(oneRes.status, 200);

    const badIdRes = await fetch(`${baseUrl}/api/v1/forecasts/not-a-uuid`);
    assert.equal(badIdRes.status, 400);

    const missingIdRes = await fetch(`${baseUrl}/api/v1/forecasts/${MISSING_ID}`);
    assert.equal(missingIdRes.status, 404);

    const jForecastRes = await fetch(`${baseUrl}/api/v1/forecasts/junctions/${JUNCTION_ID}`);
    const jForecastBody = await jForecastRes.json();
    assert.equal(jForecastRes.status, 200);
    assert.equal(jForecastBody.data.junction.code, 'TP-ORR-01');
    assert.equal(jForecastBody.data.forecasts.length, 1);

    const cmpRes = await fetch(`${baseUrl}/api/v1/forecasts/compare`);
    const cmpBody = await cmpRes.json();
    assert.equal(cmpRes.status, 200);
    assert.equal(cmpBody.data.evaluation.status, 'evaluated');
    assert.equal(cmpBody.data.evaluation.matchedCount, 1);
    assert.equal(cmpBody.data.comparisons[0].vehicleDifference, 40);
    assert.equal(cmpBody.data.comparisons[0].vehiclePercentageError, 10);
  });

  it('isolates GET /api/v1/forecasts/compare to weighted_diurnal_trend_v1 by default and honors explicit modelName filter', async () => {
    const statRow = {
      id: FORECAST_ID,
      junction_id: JUNCTION_ID,
      scenario_id: SCENARIO_ID,
      vehicle_category_id: null,
      target_interval_start: '2026-12-17T12:00:00.000Z',
      target_interval_end: '2026-12-17T12:15:00.000Z',
      horizon_minutes: 30,
      predicted_vehicle_count: 420,
      predicted_pcu: 400,
      predicted_congestion_index: 0.3556,
      predicted_congestion_level: 'low',
      confidence_lower: 390,
      confidence_upper: 450,
      confidence_score: 0.88,
      model_name: FORECAST_MODEL_NAME,
      model_version: FORECAST_MODEL_VERSION,
      forecast_generated_at: '2026-12-17T12:00:00.000Z',
      is_predicted: true,
      is_simulated_basis: true,
      junctions: MOCK_JUNCTION,
      vehicle_categories: null,
    };

    const mlRow = {
      ...statRow,
      id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      predicted_vehicle_count: 500,
      predicted_pcu: 480,
      model_name: 'traffic_ml_model_v1',
      model_version: 'v2',
    };

    const baseUrl = await startServerWithMock(
      createForecastMockClient({
        storedForecasts: [statRow, mlRow],
        actualObsForCompare: [
          {
            id: 'obs-match-cmp',
            junction_id: JUNCTION_ID,
            scenario_id: SCENARIO_ID,
            interval_start: '2026-12-17T12:00:00.000Z',
            interval_end: '2026-12-17T12:15:00.000Z',
            total_vehicles: 400,
            total_pcu: 380,
            congestion_index: 0.3378,
            congestion_level: 'low',
          },
        ],
      }),
    );

    // Default compare must ignore persisted traffic_ml_model_v1 rows
    const defaultCmpRes = await fetch(`${baseUrl}/api/v1/forecasts/compare`);
    const defaultCmpBody = await defaultCmpRes.json();
    assert.equal(defaultCmpRes.status, 200);
    assert.equal(defaultCmpBody.data.evaluation.matchedCount, 1);
    assert.equal(defaultCmpBody.data.evaluation.vehicleMetrics.mae, 20);
    assert.equal(defaultCmpBody.data.comparisons[0].forecastId, FORECAST_ID);

    // Explicit modelName filter selects traffic_ml_model_v1 only
    const mlCmpRes = await fetch(`${baseUrl}/api/v1/forecasts/compare?modelName=traffic_ml_model_v1`);
    const mlCmpBody = await mlCmpRes.json();
    assert.equal(mlCmpRes.status, 200);
    assert.equal(mlCmpBody.data.evaluation.matchedCount, 1);
    assert.equal(mlCmpBody.data.evaluation.vehicleMetrics.mae, 100);
    assert.equal(mlCmpBody.data.comparisons[0].forecastId, 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee');
  });
});

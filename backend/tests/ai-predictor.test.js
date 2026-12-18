import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import { generateGroundedExplanation } from '../src/ai/llm-explainer.js';
import {
  buildFeatureVector,
  computeLagFeatures,
  computeTemporalFeatures,
} from '../src/ai/feature-engineering.js';
import {
  generateMlJunctionPredictions,
  loadMlModelArtifact,
  predictSingleStepFromArtifact,
} from '../src/ai/ml-predictor.js';

const JUNCTION_ID_1 = '11111111-1111-4111-8111-111111111111';
const JUNCTION_ID_2 = '22222222-2222-4222-8222-222222222222';
const SCENARIO_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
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

const MOCK_JUNCTION_1 = {
  id: JUNCTION_ID_1,
  code: 'TP-ORR-01',
  name: 'Silk Board Demo Interchange',
  corridor: 'South Ring Arterial (Demo)',
  junction_type: 'flyover_interchange',
  lane_count: 8,
  hourly_capacity_pcu: 4500,
  is_active: true,
};

const MOCK_JUNCTION_2 = {
  id: JUNCTION_ID_2,
  code: 'TP-ORR-02',
  name: 'Marathahalli Demo Cross',
  corridor: 'East Tech Corridor (Demo)',
  junction_type: 'signalized_4way',
  lane_count: 6,
  hourly_capacity_pcu: 3400,
  is_active: true,
};

function buildHistoricalObs(
  junctionId = JUNCTION_ID_1,
  totals = [340, 365, 390, 415, 440, 460],
  endIso = '2026-12-17T12:00:00.000Z',
) {
  const endMs = Date.parse(endIso);
  return totals.map((total, idx) => {
    const stepFromEnd = totals.length - idx;
    const intervalStart = new Date(endMs - stepFromEnd * 15 * 60 * 1000);
    const intervalEnd = new Date(intervalStart.getTime() + 15 * 60 * 1000);
    return {
      id: `obs-${junctionId}-${idx}`,
      junction_id: junctionId,
      scenario_id: SCENARIO_ID,
      interval_start: intervalStart.toISOString(),
      interval_end: intervalEnd.toISOString(),
      interval_minutes: 15,
      total_vehicles: total,
      total_pcu: total,
      congestion_index: Number((total / 1125).toFixed(4)),
      congestion_level: total / 1125 >= 0.5 ? 'moderate' : 'low',
      observation_vehicle_counts: [
        { vehicle_category_id: 'c1', vehicle_count: Math.round(total * 0.35), pcu_equivalent: total * 0.35 },
        { vehicle_category_id: 'c2', vehicle_count: Math.round(total * 0.38), pcu_equivalent: total * 0.19 },
        { vehicle_category_id: 'c3', vehicle_count: Math.round(total * 0.13), pcu_equivalent: total * 0.104 },
        { vehicle_category_id: 'c4', vehicle_count: Math.round(total * 0.06), pcu_equivalent: total * 0.18 },
        { vehicle_category_id: 'c5', vehicle_count: Math.round(total * 0.04), pcu_equivalent: total * 0.06 },
        { vehicle_category_id: 'c6', vehicle_count: Math.round(total * 0.02), pcu_equivalent: total * 0.06 },
        { vehicle_category_id: 'c7', vehicle_count: Math.round(total * 0.02), pcu_equivalent: total * 0.005 },
      ],
      turning_movements: [
        { movement_type: 'straight', vehicle_count: Math.round(total * 0.6) },
        { movement_type: 'left', vehicle_count: Math.round(total * 0.22) },
        { movement_type: 'right', vehicle_count: total - Math.round(total * 0.6) - Math.round(total * 0.22) },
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

function createAiMockClient({
  junctions = [MOCK_JUNCTION_1, MOCK_JUNCTION_2],
  historicalByJunction = {
    [JUNCTION_ID_1]: buildHistoricalObs(JUNCTION_ID_1),
    [JUNCTION_ID_2]: buildHistoricalObs(JUNCTION_ID_2, [280, 295, 310, 325]),
  },
  storedPredictions = [],
  rpcError = null,
  rpcSpy = null,
} = {}) {
  return {
    from(tableName) {
      if (tableName === 'simulation_scenarios') {
        return {
          select() {
            const chain = {
              eq() { return chain; },
              async maybeSingle() { return { data: MOCK_SCENARIO, error: null }; },
            };
            return chain;
          },
        };
      }

      if (tableName === 'junctions') {
        return {
          select() {
            let eqId = null;
            let inIds = null;
            const chain = {
              eq(col, val) {
                if (col === 'id') eqId = val;
                return chain;
              },
              in(_col, vals) {
                inIds = vals;
                return chain;
              },
              async maybeSingle() {
                const match = junctions.find((j) => j.id === eqId) || null;
                return { data: match, error: null };
              },
              order: async () => ({
                data: inIds ? junctions.filter((j) => inIds.includes(j.id)) : junctions,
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
          select() {
            let targetJId = null;
            const chain = {
              eq(col, val) {
                if (col === 'junction_id') targetJId = val;
                return chain;
              },
              lte() { return chain; },
              order() { return chain; },
              async limit() {
                return { data: historicalByJunction[targetJId] || [], error: null };
              },
            };
            return chain;
          },
        };
      }

      if (tableName === 'traffic_forecasts') {
        return {
          select() {
            let isCatNotNull = false;
            const chain = {
              is() { return chain; },
              not(_c, op) {
                if (op === 'is') isCatNotNull = true;
                return chain;
              },
              in() { return chain; },
              eq() { return chain; },
              gte() { return chain; },
              lte() { return chain; },
              order() { return chain; },
              async limit() {
                return { data: isCatNotNull ? [] : storedPredictions, error: null };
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
      return { data: { inserted_forecasts: args.p_forecasts.length }, error: null };
    },
  };
}

describe('ML Artifact Loading & Inference Engine', () => {
  it('loads exported traffic_ml_model_v1 artifact and throws on missing path', () => {
    const artifact = loadMlModelArtifact();
    assert.equal(artifact.modelName, 'traffic_ml_model_v1');
    assert.equal(artifact.evaluation.isSimulationData, true);
    assert.ok(Array.isArray(artifact.featureNames) && artifact.featureNames.length > 20);

    assert.throws(
      () => loadMlModelArtifact(new URL('./nonexistent-artifact.json', import.meta.url), { bypassCache: true }),
      (err) => err.statusCode === 500 && err.code === 'ML_MODEL_ARTIFACT_MISSING',
    );
  });

  it('generates multi-horizon predictions with exact 7-category sums and no future leakage', () => {
    const artifact = loadMlModelArtifact();
    const obsWithFuture = [
      ...buildHistoricalObs(JUNCTION_ID_1, [340, 365, 390, 415], '2026-12-17T12:00:00.000Z'),
      // Future row after origin should be filtered out strictly
      ...buildHistoricalObs(JUNCTION_ID_1, [9999], '2026-12-17T12:30:00.000Z'),
    ];

    for (const horizonMinutes of [15, 30, 60, 120]) {
      const result = generateMlJunctionPredictions({
        artifact,
        junction: MOCK_JUNCTION_1,
        scenario: MOCK_SCENARIO,
        vehicleCategories: MOCK_CATEGORIES,
        historicalObservations: obsWithFuture,
        startTimestamp: '2026-12-17T12:00:00.000Z',
        horizonMinutes,
      });

      const expectedSteps = horizonMinutes / 15;
      assert.equal(result.predictions.length, expectedSteps);
      assert.equal(result.forecastDbRows.length, expectedSteps * 8);
      assert.equal(result.continuity.status, 'contiguous');
      assert.equal(result.continuity.originGapMinutes, 0);

      for (const pred of result.predictions) {
        assert.ok(pred.predictedVehicleCount >= 0 && pred.predictedVehicleCount < 2000);
        assert.ok(pred.confidenceUpper >= pred.confidenceLower);
        assert.equal(pred.categoryBreakdown.length, 7);
        const catSum = pred.categoryBreakdown.reduce((s, c) => s + c.predictedVehicleCount, 0);
        assert.equal(catSum, pred.predictedVehicleCount);
      }
    }
  });

  it('rejects missing prior historical observations with 400 INSUFFICIENT_HISTORICAL_DATA', () => {
    const artifact = loadMlModelArtifact();
    assert.throws(
      () =>
        generateMlJunctionPredictions({
          artifact,
          junction: MOCK_JUNCTION_1,
          scenario: MOCK_SCENARIO,
          vehicleCategories: MOCK_CATEGORIES,
          historicalObservations: [],
          startTimestamp: '2026-12-17T12:00:00.000Z',
          horizonMinutes: 60,
        }),
      (err) => err.statusCode === 400 && err.code === 'INSUFFICIENT_HISTORICAL_DATA',
    );
  });

  it('validates timestamp continuity: allows minor 15m gap, isolates internal gaps, and rejects stale >30m origins', () => {
    const artifact = loadMlModelArtifact();
    const baseObs = buildHistoricalObs(
      JUNCTION_ID_1,
      [340, 365, 390, 415],
      '2026-12-17T12:00:00.000Z',
    );

    // 1. Minor 15-minute gap (1 missed interval) allowed with minor_gap_detected status
    const minorGapRes = generateMlJunctionPredictions({
      artifact,
      junction: MOCK_JUNCTION_1,
      scenario: MOCK_SCENARIO,
      vehicleCategories: MOCK_CATEGORIES,
      historicalObservations: baseObs,
      startTimestamp: '2026-12-17T12:15:00.000Z',
      horizonMinutes: 30,
    });
    assert.equal(minorGapRes.continuity.status, 'minor_gap_detected');
    assert.equal(minorGapRes.continuity.originGapMinutes, 15);
    assert.equal(minorGapRes.predictions.length, 2);

    // 2. Large stale gap (2 hours) rejected with 400 STALE_HISTORICAL_DATA
    assert.throws(
      () =>
        generateMlJunctionPredictions({
          artifact,
          junction: MOCK_JUNCTION_1,
          scenario: MOCK_SCENARIO,
          vehicleCategories: MOCK_CATEGORIES,
          historicalObservations: baseObs,
          startTimestamp: '2026-12-17T14:00:00.000Z',
          horizonMinutes: 60,
        }),
      (err) => err.statusCode === 400 && err.code === 'STALE_HISTORICAL_DATA',
    );

    // 3. Internal missing intervals (3h gap before recent 2 intervals) + malformed row
    const oldObs = buildHistoricalObs(JUNCTION_ID_1, [100, 110], '2026-12-17T08:00:00.000Z');
    const recentObs = buildHistoricalObs(JUNCTION_ID_1, [400, 420], '2026-12-17T12:00:00.000Z');
    const malformedObs = {
      ...recentObs[0],
      interval_start: 'invalid-date',
      interval_end: '2026-12-17T11:30:00.000Z',
    };
    const irregularRes = generateMlJunctionPredictions({
      artifact,
      junction: MOCK_JUNCTION_1,
      scenario: MOCK_SCENARIO,
      vehicleCategories: MOCK_CATEGORIES,
      historicalObservations: [...oldObs, malformedObs, ...recentObs],
      startTimestamp: '2026-12-17T12:00:00.000Z',
      horizonMinutes: 60,
    });
    assert.equal(irregularRes.continuity.status, 'irregular_intervals_detected');
    assert.equal(irregularRes.continuity.internalGapCount, 1);
    assert.equal(irregularRes.continuity.malformedSkippedCount, 1);
    assert.equal(irregularRes.continuity.contiguousLagCount, 2);
    assert.equal(irregularRes.predictions.length, 4);
  });
});

describe('Grounded LLM Explanation Service', () => {
  const sampleAnalytics = {
    junctionId: JUNCTION_ID_1,
    junctionCode: 'TP-ORR-01',
    junctionName: 'Silk Board Demo Interchange',
    predictionHorizon: 60,
    modelName: 'traffic_ml_model_v1',
    trend: {
      direction: 'increasing',
      percentChange: 8.4,
      averagePredictedVehicles: 452,
    },
    peakInterval: {
      timestamp: '2026-12-17T12:45:00.000Z',
      intervalEnd: '2026-12-17T13:00:00.000Z',
      predictedVehicleCount: 470,
      predictedPCU: 445.5,
      congestionLevel: 'Moderate',
    },
    highCongestionIntervals: [],
    dominantCategories: [
      { categoryCode: 'two_wheeler', categoryName: 'Two-wheelers', sharePct: 38.2 },
      { categoryCode: 'car', categoryName: 'Cars', sharePct: 34.1 },
    ],
    historicalComparison: {
      recentAverageVehicles: 417,
    },
  };

  it('falls back cleanly to deterministic grounded analytics when no API key is configured', async () => {
    const explanation = await generateGroundedExplanation(sampleAnalytics, { env: {} });
    assert.equal(explanation.llmUsed, false);
    assert.equal(explanation.mode, 'structured_analytics_fallback');
    assert.equal(explanation.isSimulationData, true);
    assert.ok(explanation.summary.includes('Silk Board Demo Interchange'));
    assert.ok(explanation.highlights.length >= 4);
  });

  it('falls back gracefully when free-tier LLM provider fails or rate-limits (HTTP 429)', async () => {
    const explanation = await generateGroundedExplanation(sampleAnalytics, {
      env: { AI_EXPLANATION_PROVIDER: 'gemini', GEMINI_API_KEY: 'test-key-never-real' },
      fetchImpl: async () => new Response('rate limited', { status: 429 }),
    });
    assert.equal(explanation.llmUsed, false);
    assert.equal(explanation.mode, 'structured_analytics_fallback');
    assert.ok(explanation.fallbackReason.includes('429'));
  });

  it('returns LLM-grounded summary when free-tier Gemini responds cleanly', async () => {
    const explanation = await generateGroundedExplanation(sampleAnalytics, {
      env: { AI_EXPLANATION_PROVIDER: 'gemini', GEMINI_API_KEY: 'test-key-never-real' },
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: 'Traffic at Silk Board Demo Interchange rises +8.4% across the synthetic 60-minute horizon.\n- Two-wheelers (38.2%) and Cars (34.1%) dominate.\n- Peak reaches 470 vehicles.',
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    });
    assert.equal(explanation.llmUsed, true);
    assert.equal(explanation.provider, 'google_gemini_free_tier');
    assert.equal(explanation.mode, 'llm_grounded');
    assert.equal(explanation.highlights.length, 2);
  });
});

describe('AI Predictor REST APIs', () => {
  it('supports POST /api/v1/ai/predict for single and multiple junctions with optional persistence', async () => {
    let rpcCall = null;
    const baseUrl = await startServerWithMock(
      createAiMockClient({
        rpcSpy: (c) => { rpcCall = c; },
      }),
    );

    const singleRes = await fetch(`${baseUrl}/api/v1/ai/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        junctionId: JUNCTION_ID_1,
        horizonMinutes: 60,
        startTimestamp: '2026-12-17T12:00:00.000Z',
        persist: true,
      }),
    });
    const singleBody = await singleRes.json();

    assert.equal(singleRes.status, 200);
    assert.equal(singleBody.success, true);
    assert.equal(singleBody.data.junctionId, JUNCTION_ID_1);
    assert.equal(singleBody.data.predictionHorizon, 60);
    assert.equal(singleBody.data.predictions.length, 4);
    assert.equal(singleBody.data.model, 'traffic_ml_model_v1');
    assert.equal(singleBody.data.isSimulationData, true);
    assert.equal(singleBody.data.continuity.status, 'contiguous');
    assert.equal(singleBody.data.storageStatus, 'stored');
    assert.equal(rpcCall.fnName, 'insert_forecasts_batch');
    assert.equal(rpcCall.args.p_forecasts.length, 32);

    // Multi-junction comparison prediction
    const multiRes = await fetch(`${baseUrl}/api/v1/ai/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        horizonMinutes: 30,
        startTimestamp: '2026-12-17T12:00:00.000Z',
      }),
    });
    const multiBody = await multiRes.json();
    assert.equal(multiRes.status, 200);
    assert.equal(multiBody.data.junctionResults.length, 2);
    assert.ok(multiBody.data.analyticsSummary.comparativeJunctionNote.includes('Silk Board'));
  });

  it('validates invalid horizon, invalid junctionId, 404 junction, and duplicate persistence', async () => {
    const baseUrl = await startServerWithMock(
      createAiMockClient({
        rpcError: { code: '23505', message: 'duplicate key' },
      }),
    );

    const badHorizon = await fetch(`${baseUrl}/api/v1/ai/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ junctionId: JUNCTION_ID_1, horizonMinutes: 45 }),
    });
    assert.equal(badHorizon.status, 400);

    const badJunction = await fetch(`${baseUrl}/api/v1/ai/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ junctionId: 'not-a-uuid', horizonMinutes: 60 }),
    });
    assert.equal(badJunction.status, 400);

    const missingJunction = await fetch(`${baseUrl}/api/v1/ai/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ junctionId: MISSING_ID, horizonMinutes: 60 }),
    });
    assert.equal(missingJunction.status, 404);

    // Duplicate persistence on POST /ai/predict degrades gracefully to already_stored
    const dupPersist = await fetch(`${baseUrl}/api/v1/ai/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        junctionId: JUNCTION_ID_1,
        horizonMinutes: 30,
        startTimestamp: '2026-12-17T12:00:00.000Z',
        persist: true,
      }),
    });
    const dupBody = await dupPersist.json();
    assert.equal(dupPersist.status, 200);
    assert.equal(dupBody.data.storageStatus, 'already_stored');

    // Stale prediction origin (> 30m after latest observation) returns 400 STALE_HISTORICAL_DATA
    const staleRes = await fetch(`${baseUrl}/api/v1/ai/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        junctionId: JUNCTION_ID_1,
        horizonMinutes: 60,
        startTimestamp: '2026-12-17T15:00:00.000Z',
      }),
    });
    const staleBody = await staleRes.json();
    assert.equal(staleRes.status, 400);
    assert.equal(staleBody.error.code, 'STALE_HISTORICAL_DATA');
  });

  it('serves GET /predictions, GET /predictions/:junctionId, GET /model/evaluation, and POST /explain', async () => {
    const baseUrl = await startServerWithMock(createAiMockClient());

    const listRes = await fetch(`${baseUrl}/api/v1/ai/predictions`);
    assert.equal(listRes.status, 200);

    const jRes = await fetch(`${baseUrl}/api/v1/ai/predictions/${JUNCTION_ID_1}?horizonMinutes=30`);
    const jBody = await jRes.json();
    assert.equal(jRes.status, 200);
    assert.equal(jBody.data.source, 'on_demand_ml_inference');
    assert.equal(jBody.data.predictions.length, 2);

    const badJRes = await fetch(`${baseUrl}/api/v1/ai/predictions/invalid-uuid`);
    assert.equal(badJRes.status, 400);

    const evalRes = await fetch(`${baseUrl}/api/v1/ai/model/evaluation`);
    const evalBody = await evalRes.json();
    assert.equal(evalRes.status, 200);
    assert.equal(evalBody.data.modelName, 'traffic_ml_model_v1');
    assert.ok(evalBody.data.oneStepTestComparison.weighted_diurnal_trend_v1);
    assert.ok(evalBody.data.validFoldAverageComparison.extra_trees_regressor);
    assert.ok(evalBody.data.limitations.length >= 3);

    const explainRes = await fetch(`${baseUrl}/api/v1/ai/explain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        junctionId: JUNCTION_ID_1,
        horizonMinutes: 60,
        startTimestamp: '2026-12-17T12:00:00.000Z',
      }),
    });
    const explainBody = await explainRes.json();
    assert.equal(explainRes.status, 200);
    assert.equal(explainBody.data.isSimulationData, true);
    assert.ok(explainBody.data.explanation.summary.length > 20);
  });

  it('computes Phase 10 V2 features consistently and supports extra_trees_regressor & delta_from_wavg_8 inference', () => {
    const artifact = loadMlModelArtifact();
    assert.equal(artifact.targetMode, 'delta_from_wavg_8');
    assert.equal(artifact.featureNames.length, 32);

    const satUtc = new Date('2026-12-19T04:00:00.000Z');
    const thuUtc = new Date('2026-12-17T04:00:00.000Z');
    assert.equal(computeTemporalFeatures(satUtc).is_weekend, 1);
    assert.equal(computeTemporalFeatures(thuUtc).is_weekend, 0);

    const obs = buildHistoricalObs(JUNCTION_ID_1, [300, 320, 360, 400], '2026-12-17T12:00:00.000Z');
    const catById = new Map(MOCK_CATEGORIES.map((c) => [c.id, c.code]));
    const lagFeats = computeLagFeatures(obs, catById);
    assert.ok(lagFeats.wavg_8_vehicles > 340 && lagFeats.wavg_8_vehicles < 400);
    assert.equal(lagFeats.slope_2_vehicles, (380 - 310) / 2);

    const vec = buildFeatureVector({
      targetStart: new Date('2026-12-17T12:00:00.000Z'),
      junction: MOCK_JUNCTION_1,
      priorHistoryAsc: obs,
      categoryCodeById: catById,
      featureNames: artifact.featureNames,
    });
    assert.equal(vec.length, 32);
    assert.ok(vec.every((v) => Number.isFinite(v)));

    const wavg8Index = artifact.featureNames.indexOf('wavg_8_vehicles');
    const lag1Index = artifact.featureNames.indexOf('lag_1_vehicles');
    const pred = predictSingleStepFromArtifact(artifact.model, vec, {
      targetMode: artifact.targetMode,
      lag1Index,
      wavg8Index,
    });
    assert.ok(Number.isFinite(pred) && pred >= 0);

    const etPred = predictSingleStepFromArtifact(
      {
        kind: 'extra_trees_regressor',
        trees: [
          { childrenLeft: [-1], childrenRight: [-1], feature: [-2], threshold: [-2], value: [12.5] },
        ],
      },
      vec,
      { targetMode: 'delta_from_wavg_8', wavg8Index },
    );
    assert.equal(etPred, vec[wavg8Index] + 12.5);

    assert.throws(
      () => predictSingleStepFromArtifact({ kind: 'unknown_kind' }, vec),
      (err) => err.statusCode === 500 && err.code === 'UNSUPPORTED_ML_MODEL_KIND',
    );
  });

  it('resolves junction-specific latest timestamps when startTimestamp is omitted across skewed windows and preserves STALE_HISTORICAL_DATA guard', async () => {
    const baseUrl = await startServerWithMock(
      createAiMockClient({
        historicalByJunction: {
          [JUNCTION_ID_1]: buildHistoricalObs(
            JUNCTION_ID_1,
            [300, 320, 340, 360],
            '2026-12-17T12:00:00.000Z',
          ),
          [JUNCTION_ID_2]: buildHistoricalObs(
            JUNCTION_ID_2,
            [280, 295, 310, 325],
            '2026-12-17T13:00:00.000Z',
          ),
        },
      }),
    );

    // Earlier junction resolves its own 12:00Z latest origin automatically when startTimestamp is omitted
    const j1Res = await fetch(`${baseUrl}/api/v1/ai/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ junctionId: JUNCTION_ID_1, horizonMinutes: 60, persist: false }),
    });
    const j1Body = await j1Res.json();
    assert.equal(j1Res.status, 200);
    assert.equal(j1Body.data.predictionOrigin, '2026-12-17T12:00:00.000Z');
    assert.equal(j1Body.data.predictions[0].timestamp, '2026-12-17T12:00:00.000Z');

    // Later junction resolves its own 13:00Z latest origin automatically when startTimestamp is omitted
    const j2Res = await fetch(`${baseUrl}/api/v1/ai/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ junctionId: JUNCTION_ID_2, horizonMinutes: 60, persist: false }),
    });
    const j2Body = await j2Res.json();
    assert.equal(j2Res.status, 200);
    assert.equal(j2Body.data.predictionOrigin, '2026-12-17T13:00:00.000Z');
    assert.equal(j2Body.data.predictions[0].timestamp, '2026-12-17T13:00:00.000Z');

    // Explicit valid earlier historical origin remains allowed
    const explicitValidRes = await fetch(`${baseUrl}/api/v1/ai/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        junctionId: JUNCTION_ID_1,
        horizonMinutes: 30,
        startTimestamp: '2026-12-17T11:30:00.000Z',
        persist: false,
      }),
    });
    assert.equal(explicitValidRes.status, 200);

    // Passing global 13:00Z explicitly to the 12:00Z junction still triggers 400 STALE_HISTORICAL_DATA
    const staleOverrideRes = await fetch(`${baseUrl}/api/v1/ai/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        junctionId: JUNCTION_ID_1,
        horizonMinutes: 60,
        startTimestamp: '2026-12-17T13:00:00.000Z',
        persist: false,
      }),
    });
    const staleOverrideBody = await staleOverrideRes.json();
    assert.equal(staleOverrideRes.status, 400);
    assert.equal(staleOverrideBody.error.code, 'STALE_HISTORICAL_DATA');
  });
});

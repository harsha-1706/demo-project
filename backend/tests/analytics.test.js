import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';

const JUNCTION_ID = '11111111-1111-4111-8111-111111111111';
const MISSING_JUNCTION_ID = '99999999-9999-4999-8999-999999999999';

const SAMPLE_JUNCTION = {
  id: JUNCTION_ID,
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

function createAnalyticsMockClient({
  junctionFound = true,
  rpcResponses = {},
  rpcError = null,
  rpcSpy = null,
} = {}) {
  return {
    from(tableName) {
      if (tableName === 'junctions') {
        return {
          select() {
            const chain = {
              eq() {
                return chain;
              },
              async maybeSingle() {
                return { data: junctionFound ? SAMPLE_JUNCTION : null, error: null };
              },
            };
            return chain;
          },
        };
      }
      throw new Error(`Unexpected table query: ${tableName}`);
    },
    async rpc(fnName, args) {
      if (rpcSpy) rpcSpy({ fnName, args });
      if (rpcError) return { data: null, error: rpcError };
      return { data: rpcResponses[fnName] ?? {}, error: null };
    },
  };
}

describe('Analytics REST APIs - Valid Responses & Aggregations', () => {
  it('returns overview analytics with provenance and percentage shares', async () => {
    const baseUrl = await startServerWithMock(
      createAnalyticsMockClient({
        rpcResponses: {
          get_analytics_overview: {
            total_junctions: 10,
            observed_junction_count: 10,
            total_observations: 960,
            total_vehicles: 1000,
            total_pcu: 950.5,
            average_congestion_index: 0.625,
            dataset_start: '2026-12-17T00:00:00.000Z',
            dataset_end: '2026-12-18T00:00:00.000Z',
            peak_traffic_interval: {
              observation_id: 'obs-1',
              junction_id: JUNCTION_ID,
              junction_code: 'TP-ORR-01',
              junction_name: 'Silk Board Demo Interchange',
              interval_start: '2026-12-17T03:30:00.000Z',
              interval_end: '2026-12-17T03:45:00.000Z',
              total_vehicles: 900,
              total_pcu: 850,
              congestion_index: 0.85,
              congestion_level: 'high',
            },
            most_congested_junction: {
              junction_id: JUNCTION_ID,
              junction_code: 'TP-ORR-01',
              junction_name: 'Silk Board Demo Interchange',
              corridor: 'South Ring Arterial (Demo)',
              average_congestion_index: 0.72,
              max_congestion_index: 1.05,
              total_vehicles: 20000,
              observation_count: 96,
            },
            vehicle_category_distribution: [
              { code: 'car', name: 'Cars', display_order: 1, total_vehicles: 400, pcu_contribution: 400 },
              { code: 'two_wheeler', name: 'Two-wheelers', display_order: 2, total_vehicles: 600, pcu_contribution: 300 },
            ],
          },
        },
      }),
    );

    const res = await fetch(`${baseUrl}/api/v1/analytics/overview`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data.totalJunctions, 10);
    assert.equal(body.data.totalObservations, 960);
    assert.equal(body.data.totalVehicles, 1000);
    assert.equal(body.data.isSimulated, true);
    assert.equal(body.data.dataSource, 'simulated');
    assert.equal(body.data.vehicleCategoryDistribution[0].percentageShare, 40);
    assert.equal(body.data.vehicleCategoryDistribution[1].percentageShare, 60);
    assert.equal(body.meta.isSimulated, true);
    assert.equal(body.meta.dataSource, 'simulated');
  });

  it('returns single-junction analytics with turning movements and category breakdown', async () => {
    const baseUrl = await startServerWithMock(
      createAnalyticsMockClient({
        rpcResponses: {
          get_analytics_junction_detail: {
            observation_count: 96,
            total_vehicles: 500,
            total_pcu: 450,
            average_congestion_index: 0.52,
            average_speed_kmh: 28.4,
            dataset_start: '2026-12-17T00:00:00.000Z',
            dataset_end: '2026-12-18T00:00:00.000Z',
            highest_traffic_interval: {
              observation_id: 'obs-hi',
              interval_start: '2026-12-17T12:30:00.000Z',
              interval_end: '2026-12-17T12:45:00.000Z',
              total_vehicles: 800,
              total_pcu: 750,
              congestion_index: 0.88,
              congestion_level: 'high',
              avg_speed_kmh: 16.5,
            },
            lowest_traffic_interval: {
              observation_id: 'obs-lo',
              interval_start: '2026-12-17T21:00:00.000Z',
              interval_end: '2026-12-17T21:15:00.000Z',
              total_vehicles: 80,
              total_pcu: 72,
              congestion_index: 0.14,
              congestion_level: 'low',
              avg_speed_kmh: 46.2,
            },
            vehicle_category_distribution: [
              { code: 'car', name: 'Cars', display_order: 1, total_vehicles: 250, pcu_contribution: 250 },
              { code: 'two_wheeler', name: 'Two-wheelers', display_order: 2, total_vehicles: 250, pcu_contribution: 125 },
            ],
            turning_movements: {
              left_count: 125,
              right_count: 100,
              straight_count: 275,
              total_movements: 500,
            },
          },
        },
      }),
    );

    const res = await fetch(`${baseUrl}/api/v1/analytics/junctions/${JUNCTION_ID}`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.data.junction.code, 'TP-ORR-01');
    assert.equal(body.data.observationCount, 96);
    assert.equal(body.data.averageSpeedKmh, 28.4);
    assert.equal(body.data.turningMovementDistribution.totalMovements, 500);
    assert.equal(body.data.turningMovementDistribution.left.percentageShare, 25);
    assert.equal(body.data.turningMovementDistribution.right.percentageShare, 20);
    assert.equal(body.data.turningMovementDistribution.straight.percentageShare, 55);
  });

  it('returns time-bucketed traffic trends and tracks excluded partial buckets', async () => {
    let capturedArgs = null;
    const baseUrl = await startServerWithMock(
      createAnalyticsMockClient({
        rpcSpy: ({ args }) => {
          capturedArgs = args;
        },
        rpcResponses: {
          get_analytics_traffic_trends: {
            min_stored_interval_minutes: 15,
            partial_buckets_excluded: 2,
            buckets: [
              {
                bucket_start: '2026-12-17T01:00:00.000Z',
                bucket_end: '2026-12-17T02:00:00.000Z',
                interval_minutes: 60,
                observation_count: 4,
                junction_count: 1,
                total_vehicles: 1200,
                total_pcu: 1100,
                average_congestion_index: 0.42,
                average_speed_kmh: 34.5,
                vehicle_category_totals: {
                  car: 400,
                  two_wheeler: 500,
                  three_wheeler: 150,
                  bus: 50,
                  lcv: 50,
                  truck: 30,
                  bicycle: 20,
                },
              },
            ],
          },
        },
      }),
    );

    const res = await fetch(
      `${baseUrl}/api/v1/analytics/traffic-trends?start=2026-12-17T00:30:00.000Z&end=2026-12-17T02:00:00.000Z&junctionId=${JUNCTION_ID}&intervalMinutes=60&limit=100`,
    );
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(capturedArgs.p_interval_minutes, 60);
    assert.equal(capturedArgs.p_limit, 100);
    assert.equal(body.data.buckets.length, 1);
    assert.equal(body.data.partialBucketsExcluded, 2);
    assert.equal(body.meta.partialBucketsExcluded, 2);
  });

  it('returns vehicle distribution percentages summing cleanly', async () => {
    const baseUrl = await startServerWithMock(
      createAnalyticsMockClient({
        rpcResponses: {
          get_analytics_vehicle_distribution: {
            observation_count: 10,
            total_vehicles: 1000,
            total_pcu: 900,
            dataset_start: '2026-12-17T00:00:00.000Z',
            dataset_end: '2026-12-17T01:00:00.000Z',
            categories: [
              { code: 'car', name: 'Cars', display_order: 1, total_vehicles: 333, pcu_contribution: 333 },
              { code: 'two_wheeler', name: 'Two-wheelers', display_order: 2, total_vehicles: 334, pcu_contribution: 167 },
              { code: 'bus', name: 'Buses', display_order: 4, total_vehicles: 333, pcu_contribution: 999 },
            ],
          },
        },
      }),
    );

    const res = await fetch(`${baseUrl}/api/v1/analytics/vehicle-distribution`);
    const body = await res.json();
    const sumPct = body.data.categories.reduce((acc, c) => acc + c.percentageShare, 0);

    assert.equal(res.status, 200);
    assert.ok(Math.abs(sumPct - 100) < 0.05);
  });

  it('returns congestion summary, junction summaries, and time-series', async () => {
    const baseUrl = await startServerWithMock(
      createAnalyticsMockClient({
        rpcResponses: {
          get_analytics_congestion: {
            observation_count: 96,
            average_congestion_index: 0.65,
            max_congestion_index: 1.12,
            dataset_start: '2026-12-17T00:00:00.000Z',
            dataset_end: '2026-12-18T00:00:00.000Z',
            level_distribution: { low: 40, moderate: 30, high: 20, severe: 6 },
            most_congested_junction: {
              junction_id: JUNCTION_ID,
              junction_code: 'TP-ORR-01',
              junction_name: 'Silk Board Demo Interchange',
              corridor: 'South Ring Arterial (Demo)',
              observation_count: 96,
              average_congestion_index: 0.65,
              max_congestion_index: 1.12,
              low_count: 40,
              moderate_count: 30,
              high_count: 20,
              severe_count: 6,
            },
            junction_summaries: [
              {
                junction_id: JUNCTION_ID,
                junction_code: 'TP-ORR-01',
                junction_name: 'Silk Board Demo Interchange',
                corridor: 'South Ring Arterial (Demo)',
                observation_count: 96,
                average_congestion_index: 0.65,
                max_congestion_index: 1.12,
                low_count: 40,
                moderate_count: 30,
                high_count: 20,
                severe_count: 6,
              },
            ],
            time_series: [
              {
                bucket_start: '2026-12-17T03:00:00.000Z',
                bucket_end: '2026-12-17T04:00:00.000Z',
                observation_count: 4,
                average_congestion_index: 0.85,
                max_congestion_index: 1.02,
              },
            ],
          },
        },
      }),
    );

    const res = await fetch(`${baseUrl}/api/v1/analytics/congestion`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.data.summary.levelDistribution.severe, 6);
    assert.equal(body.data.junctionSummaries[0].averageCongestionLevel, 'moderate');
    assert.equal(body.data.junctionSummaries[0].peakCongestionLevel, 'severe');
    assert.equal(body.data.timeSeries[0].dominantCongestionLevel, 'high');
  });

  it('returns turning movement totals and junction breakdown', async () => {
    const baseUrl = await startServerWithMock(
      createAnalyticsMockClient({
        rpcResponses: {
          get_analytics_turning_movements: {
            observation_count: 96,
            dataset_start: '2026-12-17T00:00:00.000Z',
            dataset_end: '2026-12-18T00:00:00.000Z',
            left_count: 200,
            right_count: 200,
            straight_count: 600,
            total_movements: 1000,
            by_junction: [
              {
                junction_id: JUNCTION_ID,
                junction_code: 'TP-ORR-01',
                junction_name: 'Silk Board Demo Interchange',
                corridor: 'South Ring Arterial (Demo)',
                left_count: 200,
                right_count: 200,
                straight_count: 600,
                total_movements: 1000,
              },
            ],
          },
        },
      }),
    );

    const res = await fetch(`${baseUrl}/api/v1/analytics/turning-movements`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.data.totals.totalMovements, 1000);
    assert.equal(body.data.totals.straight.percentageShare, 60);
    assert.equal(body.data.byJunction[0].junctionCode, 'TP-ORR-01');
  });
});

describe('Analytics REST APIs - Empty Dataset, Validation & Error Handling', () => {
  it('handles zero observations safely without division-by-zero across endpoints', async () => {
    const baseUrl = await startServerWithMock(
      createAnalyticsMockClient({
        rpcResponses: {
          get_analytics_overview: {
            total_junctions: 10,
            observed_junction_count: 0,
            total_observations: 0,
            total_vehicles: 0,
            total_pcu: 0,
            average_congestion_index: null,
            dataset_start: null,
            dataset_end: null,
            peak_traffic_interval: null,
            most_congested_junction: null,
            vehicle_category_distribution: [
              { code: 'car', name: 'Cars', display_order: 1, total_vehicles: 0, pcu_contribution: 0 },
            ],
          },
          get_analytics_vehicle_distribution: {
            observation_count: 0,
            total_vehicles: 0,
            total_pcu: 0,
            dataset_start: null,
            dataset_end: null,
            categories: [
              { code: 'car', name: 'Cars', display_order: 1, total_vehicles: 0, pcu_contribution: 0 },
            ],
          },
          get_analytics_turning_movements: {
            observation_count: 0,
            dataset_start: null,
            dataset_end: null,
            left_count: 0,
            right_count: 0,
            straight_count: 0,
            total_movements: 0,
            by_junction: [],
          },
        },
      }),
    );

    const ov = await fetch(`${baseUrl}/api/v1/analytics/overview`).then((r) => r.json());
    assert.equal(ov.data.totalVehicles, 0);
    assert.equal(ov.data.averageCongestionIndex, null);
    assert.equal(ov.data.peakTrafficInterval, null);

    const vd = await fetch(`${baseUrl}/api/v1/analytics/vehicle-distribution`).then((r) => r.json());
    assert.equal(vd.data.categories[0].percentageShare, 0);

    const tm = await fetch(`${baseUrl}/api/v1/analytics/turning-movements`).then((r) => r.json());
    assert.equal(tm.data.totals.left.percentageShare, 0);
    assert.deepEqual(tm.data.byJunction, []);
  });

  it('validates junction UUIDs, missing junctions, date ranges, intervals, and limits', async () => {
    const baseUrl = await startServerWithMock(createAnalyticsMockClient({ junctionFound: false }));

    const badPathUuid = await fetch(`${baseUrl}/api/v1/analytics/junctions/not-a-uuid`);
    assert.equal(badPathUuid.status, 400);

    const missingJunction = await fetch(`${baseUrl}/api/v1/analytics/junctions/${MISSING_JUNCTION_ID}`);
    assert.equal(missingJunction.status, 404);

    const badQueryUuid = await fetch(`${baseUrl}/api/v1/analytics/traffic-trends?junctionId=bad`);
    assert.equal(badQueryUuid.status, 400);

    const missingQueryJunction = await fetch(
      `${baseUrl}/api/v1/analytics/congestion?junctionId=${MISSING_JUNCTION_ID}`,
    );
    assert.equal(missingQueryJunction.status, 404);

    const invertedRange = await fetch(
      `${baseUrl}/api/v1/analytics/overview?start=2026-12-18T00:00:00Z&end=2026-12-17T00:00:00Z`,
    );
    assert.equal(invertedRange.status, 400);

    const oversizedRange = await fetch(
      `${baseUrl}/api/v1/analytics/overview?start=2026-01-01T00:00:00Z&end=2026-03-01T00:00:00Z`,
    );
    assert.equal(oversizedRange.status, 400);

    const badInterval = await fetch(`${baseUrl}/api/v1/analytics/traffic-trends?intervalMinutes=5`);
    assert.equal(badInterval.status, 400);

    const badLimit = await fetch(`${baseUrl}/api/v1/analytics/traffic-trends?limit=5000`);
    assert.equal(badLimit.status, 400);
  });

  it('rejects disaggregation finer than stored observation interval', async () => {
    const baseUrl = await startServerWithMock(
      createAnalyticsMockClient({
        rpcResponses: {
          get_analytics_traffic_trends: {
            min_stored_interval_minutes: 60,
            partial_buckets_excluded: 0,
            buckets: [],
          },
        },
      }),
    );

    const res = await fetch(`${baseUrl}/api/v1/analytics/traffic-trends?intervalMinutes=15`);
    const body = await res.json();

    assert.equal(res.status, 400);
    assert.equal(body.error.code, 'UNSUPPORTED_AGGREGATION_INTERVAL');
  });

  it('returns sanitized 503 error on database failure without leaking internals', async () => {
    const baseUrl = await startServerWithMock(
      createAnalyticsMockClient({
        rpcError: { code: 'XX000', message: 'postgres://internal-secret-error' },
      }),
    );

    const res = await fetch(`${baseUrl}/api/v1/analytics/overview`);
    const raw = await res.text();
    const body = JSON.parse(raw);

    assert.equal(res.status, 503);
    assert.equal(body.error.code, 'DATABASE_UNREACHABLE');
    assert.equal(raw.includes('internal-secret-error'), false);
  });
});

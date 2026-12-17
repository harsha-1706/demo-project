import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';

let activeServer = null;

async function startServerWithMock(mockSupabaseClient) {
  const config = loadEnv({ NODE_ENV: 'test' });
  const app = createApp(config, { supabaseClient: mockSupabaseClient });

  await new Promise((resolve) => {
    activeServer = app.listen(0, '127.0.0.1', resolve);
  });

  const address = activeServer.address();
  return `http://127.0.0.1:${address.port}`;
}

function createJunctionMockClient({
  listData = [],
  singleData = null,
  error = null,
  throwErr = null,
  spy = null,
} = {}) {
  return {
    from(tableName) {
      return {
        select(columns) {
          const filters = [];
          const chain = {
            eq(col, val) {
              filters.push({ col, val });
              return chain;
            },
            async order(orderCol, orderOpts) {
              if (spy) {
                spy({ mode: 'list', tableName, columns, filters, orderCol, orderOpts });
              }
              if (throwErr) throw throwErr;
              return { data: listData, error };
            },
            async maybeSingle() {
              if (spy) {
                spy({ mode: 'single', tableName, columns, filters });
              }
              if (throwErr) throw throwErr;
              return { data: singleData, error };
            },
          };
          return chain;
        },
      };
    },
  };
}

afterEach(async () => {
  if (activeServer) {
    await new Promise((resolve) => activeServer.close(resolve));
    activeServer = null;
  }
});

describe('GET /api/v1/junctions', () => {
  it('retrieves active junctions with explicit columns and formatted response', async () => {
    let querySpy = null;
    const sampleJunction = {
      id: '11111111-1111-4111-8111-111111111111',
      code: 'BLR-SLK-01',
      name: 'Silk Board Junction',
      corridor: 'Outer Ring Road',
      city: 'Bengaluru',
      latitude: '12.917650',
      longitude: '77.623820',
      junction_type: 'flyover_interchange',
      lane_count: 8,
      hourly_capacity_pcu: 4200,
      is_active: true,
    };

    const baseUrl = await startServerWithMock(
      createJunctionMockClient({
        listData: [sampleJunction],
        spy: (q) => {
          querySpy = q;
        },
      }),
    );

    const response = await fetch(`${baseUrl}/api/v1/junctions`);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(querySpy.tableName, 'junctions');
    assert.notEqual(querySpy.columns.trim(), '*');
    assert.deepEqual(querySpy.filters, [{ col: 'is_active', val: true }]);
    assert.equal(querySpy.orderCol, 'name');

    assert.equal(body.success, true);
    assert.equal(body.meta.count, 1);
    assert.equal(body.meta.apiVersion, 'v1');
    assert.deepEqual(body.data[0], {
      id: '11111111-1111-4111-8111-111111111111',
      code: 'BLR-SLK-01',
      name: 'Silk Board Junction',
      corridor: 'Outer Ring Road',
      city: 'Bengaluru',
      latitude: 12.91765,
      longitude: 77.62382,
      junctionType: 'flyover_interchange',
      laneCount: 8,
      hourlyCapacityPcu: 4200,
      isActive: true,
    });
  });

  it('returns 200 with an empty array when junctions table is empty', async () => {
    const baseUrl = await startServerWithMock(createJunctionMockClient({ listData: [] }));
    const response = await fetch(`${baseUrl}/api/v1/junctions`);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.success, true);
    assert.deepEqual(body.data, []);
    assert.equal(body.meta.count, 0);
    assert.equal(body.meta.apiVersion, 'v1');
  });

  it('returns sanitized 503 error when junctions query fails', async () => {
    const baseUrl = await startServerWithMock(
      createJunctionMockClient({
        error: { message: 'postgres://internal-failure' },
      }),
    );

    const response = await fetch(`${baseUrl}/api/v1/junctions`);
    const rawText = await response.text();
    const body = JSON.parse(rawText);

    assert.equal(response.status, 503);
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'DATABASE_UNREACHABLE');
    assert.equal(body.error.message, 'Database query failed.');
    assert.equal(rawText.includes('postgres://'), false);
  });
});

describe('GET /api/v1/junctions/:id', () => {
  const validUuid = '22222222-2222-4222-8222-222222222222';

  it('returns 200 with the matching active junction for a valid UUID', async () => {
    let querySpy = null;
    const baseUrl = await startServerWithMock(
      createJunctionMockClient({
        singleData: {
          id: validUuid,
          code: 'BLR-HBL-01',
          name: 'Hebbal Flyover',
          corridor: 'Bellary Road',
          city: 'Bengaluru',
          latitude: '13.035800',
          longitude: '77.597000',
          junction_type: 'flyover_interchange',
          lane_count: 6,
          hourly_capacity_pcu: 3600,
          is_active: true,
        },
        spy: (q) => {
          querySpy = q;
        },
      }),
    );

    const response = await fetch(`${baseUrl}/api/v1/junctions/${validUuid}`);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(querySpy.filters, [
      { col: 'id', val: validUuid },
      { col: 'is_active', val: true },
    ]);
    assert.equal(body.success, true);
    assert.equal(body.data.id, validUuid);
    assert.equal(body.data.code, 'BLR-HBL-01');
    assert.equal(body.meta.apiVersion, 'v1');
  });

  it('returns 404 when no active junction matches a valid UUID', async () => {
    const baseUrl = await startServerWithMock(createJunctionMockClient({ singleData: null }));
    const response = await fetch(`${baseUrl}/api/v1/junctions/${validUuid}`);
    const body = await response.json();

    assert.equal(response.status, 404);
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'JUNCTION_NOT_FOUND');
  });

  it('returns 400 for an invalid UUID without querying the database', async () => {
    let queried = false;
    const baseUrl = await startServerWithMock(
      createJunctionMockClient({
        spy: () => {
          queried = true;
        },
      }),
    );

    const response = await fetch(`${baseUrl}/api/v1/junctions/not-a-uuid`);
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(queried, false);
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'INVALID_ID');
  });

  it('returns sanitized 503 when single-junction query fails', async () => {
    const baseUrl = await startServerWithMock(
      createJunctionMockClient({
        throwErr: new Error('network error'),
      }),
    );

    const response = await fetch(`${baseUrl}/api/v1/junctions/${validUuid}`);
    const body = await response.json();

    assert.equal(response.status, 503);
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'DATABASE_UNREACHABLE');
  });
});

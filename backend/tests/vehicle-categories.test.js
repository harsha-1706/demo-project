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

function createCategoryMockClient({ data = [], error = null, throwErr = null, spy = null } = {}) {
  return {
    from(tableName) {
      return {
        select(columns) {
          return {
            async order(orderCol, orderOpts) {
              if (spy) {
                spy({ tableName, columns, orderCol, orderOpts });
              }
              if (throwErr) {
                throw throwErr;
              }
              return { data, error };
            },
          };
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

describe('GET /api/v1/vehicle-categories', () => {
  it('retrieves vehicle categories ordered by display_order with explicit column selection', async () => {
    let querySpy = null;
    const rows = [
      { id: 'u1', code: 'car', name: 'Cars', pcu_factor: '1.00', display_order: 1, description: 'Passenger cars' },
      { id: 'u2', code: 'two_wheeler', name: 'Two-wheelers', pcu_factor: '0.50', display_order: 2, description: null },
      { id: 'u3', code: 'three_wheeler', name: 'Three-wheelers', pcu_factor: '0.80', display_order: 3, description: null },
      { id: 'u4', code: 'bus', name: 'Buses', pcu_factor: '3.00', display_order: 4, description: null },
      { id: 'u5', code: 'lcv', name: 'Light Commercial Vehicles (LCVs)', pcu_factor: '1.50', display_order: 5, description: null },
      { id: 'u6', code: 'truck', name: 'Trucks', pcu_factor: '3.00', display_order: 6, description: null },
      { id: 'u7', code: 'bicycle', name: 'Bicycles', pcu_factor: '0.25', display_order: 7, description: null },
    ];

    const baseUrl = await startServerWithMock(
      createCategoryMockClient({
        data: rows,
        spy: (q) => {
          querySpy = q;
        },
      }),
    );

    const response = await fetch(`${baseUrl}/api/v1/vehicle-categories`);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(querySpy.tableName, 'vehicle_categories');
    assert.notEqual(querySpy.columns.trim(), '*');
    assert.equal(querySpy.orderCol, 'display_order');
    assert.deepEqual(querySpy.orderOpts, { ascending: true });

    assert.equal(body.success, true);
    assert.equal(body.meta.count, 7);
    assert.equal(body.meta.apiVersion, 'v1');
    assert.equal(body.data.length, 7);
    assert.deepEqual(body.data[0], {
      id: 'u1',
      code: 'car',
      name: 'Cars',
      pcuFactor: 1,
      displayOrder: 1,
      description: 'Passenger cars',
    });
    assert.deepEqual(
      body.data.map((item) => item.displayOrder),
      [1, 2, 3, 4, 5, 6, 7],
    );
  });

  it('returns 200 with an empty array when no vehicle categories exist', async () => {
    const baseUrl = await startServerWithMock(createCategoryMockClient({ data: [] }));
    const response = await fetch(`${baseUrl}/api/v1/vehicle-categories`);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.success, true);
    assert.deepEqual(body.data, []);
    assert.equal(body.meta.count, 0);
    assert.equal(body.meta.apiVersion, 'v1');
  });

  it('returns sanitized 503 error when database query fails', async () => {
    const baseUrl = await startServerWithMock(
      createCategoryMockClient({
        data: null,
        error: { message: 'secret postgres connection error' },
      }),
    );

    const response = await fetch(`${baseUrl}/api/v1/vehicle-categories`);
    const rawText = await response.text();
    const body = JSON.parse(rawText);

    assert.equal(response.status, 503);
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'DATABASE_UNREACHABLE');
    assert.equal(body.error.message, 'Database query failed.');
    assert.equal(rawText.includes('secret postgres'), false);
  });
});

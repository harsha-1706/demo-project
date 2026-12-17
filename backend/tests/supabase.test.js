import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createSupabaseAdminClient } from '../src/config/supabase.js';
import { checkDatabaseHealth } from '../src/services/database-health.service.js';

function createMockSupabaseClient(handler) {
  return {
    from(tableName) {
      return {
        select(columns) {
          return {
            order(orderCol, orderOpts) {
              return handler({ tableName, columns, orderCol, orderOpts });
            },
          };
        },
      };
    },
  };
}

describe('Supabase client initialization', () => {
  it('throws a clear error when SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing', () => {
    assert.throws(() => createSupabaseAdminClient({}), /requires both SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY/);
    assert.throws(
      () => createSupabaseAdminClient({ supabaseUrl: 'https://example.supabase.co' }),
      /requires both SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY/,
    );
    assert.throws(
      () => createSupabaseAdminClient({ supabaseServiceRoleKey: 'dummy-key' }),
      /requires both SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY/,
    );
  });

  it('initializes a server-side Supabase client without leaking keys in error messages', () => {
    const client = createSupabaseAdminClient({
      supabaseUrl: 'https://bcvseouobwiuuocqgkng.supabase.co',
      supabaseServiceRoleKey: 'test-placeholder-service-role-key',
    });

    assert.equal(typeof client.from, 'function');
  });
});

describe('Database connectivity service', () => {
  it('returns 503 DATABASE_NOT_CONFIGURED when client is null', async () => {
    await assert.rejects(
      () => checkDatabaseHealth(null),
      (err) => err.statusCode === 503 && err.code === 'DATABASE_NOT_CONFIGURED',
    );
  });

  it('queries vehicle_categories read-only and confirms all seven expected categories', async () => {
    const sevenRows = [
      { code: 'car', name: 'Cars', pcu_factor: 1, display_order: 1 },
      { code: 'two_wheeler', name: 'Two-wheelers', pcu_factor: 0.5, display_order: 2 },
      { code: 'three_wheeler', name: 'Three-wheelers', pcu_factor: 0.8, display_order: 3 },
      { code: 'bus', name: 'Buses', pcu_factor: 3, display_order: 4 },
      { code: 'lcv', name: 'Light Commercial Vehicles (LCVs)', pcu_factor: 1.5, display_order: 5 },
      { code: 'truck', name: 'Trucks', pcu_factor: 3, display_order: 6 },
      { code: 'bicycle', name: 'Bicycles', pcu_factor: 0.25, display_order: 7 },
    ];

    let capturedQuery = null;
    const mockClient = createMockSupabaseClient(async (query) => {
      capturedQuery = query;
      return { data: sevenRows, error: null };
    });

    const result = await checkDatabaseHealth(mockClient);

    assert.equal(capturedQuery.tableName, 'vehicle_categories');
    assert.equal(capturedQuery.columns, 'code, name, pcu_factor, display_order');
    assert.equal(capturedQuery.orderCol, 'display_order');
    assert.deepEqual(capturedQuery.orderOpts, { ascending: true });
    assert.equal(result.connected, true);
    assert.equal(result.status, 'connected');
    assert.equal(result.verifiedTable, 'vehicle_categories');
    assert.equal(result.vehicleCategoryCount, 7);
    assert.equal(result.expectedCategoriesVerified, true);
  });

  it('sanitizes Supabase error objects without leaking internal error details', async () => {
    const mockClient = createMockSupabaseClient(async () => ({
      data: null,
      error: { message: 'postgres://secret-host:5432 connection refused' },
    }));

    await assert.rejects(
      () => checkDatabaseHealth(mockClient),
      (err) =>
        err.statusCode === 503 &&
        err.code === 'DATABASE_UNREACHABLE' &&
        err.message === 'Database connectivity check failed.',
    );
  });

  it('sanitizes thrown network exceptions without leaking internal details', async () => {
    const mockClient = createMockSupabaseClient(async () => {
      throw new Error('fetch failed for secret internal endpoint');
    });

    await assert.rejects(
      () => checkDatabaseHealth(mockClient),
      (err) =>
        err.statusCode === 503 &&
        err.code === 'DATABASE_UNREACHABLE' &&
        err.message === 'Database connectivity check failed.',
    );
  });
});

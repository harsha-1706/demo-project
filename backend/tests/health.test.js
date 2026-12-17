import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import { createErrorHandler } from '../src/middleware/error.middleware.js';

let activeServer = null;

async function startTestServer(envOverrides = {}, dependencies = {}) {
  const config = loadEnv({ NODE_ENV: 'test', ...envOverrides });
  const app = createApp(config, dependencies);

  await new Promise((resolve) => {
    activeServer = app.listen(0, '127.0.0.1', resolve);
  });

  const address = activeServer.address();
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    config,
  };
}

afterEach(async () => {
  if (activeServer) {
    await new Promise((resolve) => activeServer.close(resolve));
    activeServer = null;
  }
});

describe('TrafficPulse backend HTTP endpoints', () => {
  it('responds with structured health metadata on GET /api/v1/health', async () => {
    const { baseUrl } = await startTestServer();
    const response = await fetch(`${baseUrl}/api/v1/health`);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') || '', /application\/json/);
    assert.equal(body.success, true);
    assert.equal(body.service, 'trafficpulse-backend');
    assert.equal(body.status, 'ok');
    assert.equal(body.environment, 'test');
    assert.equal(body.apiVersion, 'v1');
    assert.equal(body.database.checked, false);
    assert.ok(!Number.isNaN(Date.parse(body.timestamp)));
  });

  it('reports 200 connected on GET /api/v1/health/database with injected Supabase client', async () => {
    const fakeServiceRoleSecret = 'super-secret-service-role-token-should-never-leak';
    const mockSupabaseClient = {
      from() {
        return {
          select() {
            return {
              order: async () => ({
                data: [
                  { code: 'car', name: 'Cars', pcu_factor: 1, display_order: 1 },
                  { code: 'two_wheeler', name: 'Two-wheelers', pcu_factor: 0.5, display_order: 2 },
                  { code: 'three_wheeler', name: 'Three-wheelers', pcu_factor: 0.8, display_order: 3 },
                  { code: 'bus', name: 'Buses', pcu_factor: 3, display_order: 4 },
                  { code: 'lcv', name: 'Light Commercial Vehicles (LCVs)', pcu_factor: 1.5, display_order: 5 },
                  { code: 'truck', name: 'Trucks', pcu_factor: 3, display_order: 6 },
                  { code: 'bicycle', name: 'Bicycles', pcu_factor: 0.25, display_order: 7 },
                ],
                error: null,
              }),
            };
          },
        };
      },
    };

    const { baseUrl } = await startTestServer(
      {
        SUPABASE_URL: 'https://bcvseouobwiuuocqgkng.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: fakeServiceRoleSecret,
      },
      { supabaseClient: mockSupabaseClient },
    );

    const response = await fetch(`${baseUrl}/api/v1/health/database`);
    const rawText = await response.text();
    const body = JSON.parse(rawText);

    assert.equal(response.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.status, 'ok');
    assert.equal(body.apiVersion, 'v1');
    assert.equal(body.database.connected, true);
    assert.equal(body.database.status, 'connected');
    assert.equal(body.database.verifiedTable, 'vehicle_categories');
    assert.equal(body.database.vehicleCategoryCount, 7);
    assert.equal(body.database.expectedCategoriesVerified, true);
    assert.equal(rawText.includes(fakeServiceRoleSecret), false);
    assert.equal(rawText.includes('bcvseouobwiuuocqgkng.supabase.co'), false);
  });

  it('returns 503 safe error on GET /api/v1/health/database when database is not configured', async () => {
    const { baseUrl } = await startTestServer({}, { supabaseClient: null });
    const response = await fetch(`${baseUrl}/api/v1/health/database`);
    const body = await response.json();

    assert.equal(response.status, 503);
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'DATABASE_NOT_CONFIGURED');
    assert.equal(body.error.message, 'Database client is not configured.');
  });

  it('returns 503 sanitized error on GET /api/v1/health/database when query fails', async () => {
    const mockSupabaseClient = {
      from() {
        return {
          select() {
            return {
              order: async () => ({
                data: null,
                error: { message: 'internal connection string postgresql://user:pass@host' },
              }),
            };
          },
        };
      },
    };

    const { baseUrl } = await startTestServer({}, { supabaseClient: mockSupabaseClient });
    const response = await fetch(`${baseUrl}/api/v1/health/database`);
    const rawText = await response.text();
    const body = JSON.parse(rawText);

    assert.equal(response.status, 503);
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'DATABASE_UNREACHABLE');
    assert.equal(body.error.message, 'Database connectivity check failed.');
    assert.equal(rawText.includes('postgresql://'), false);
  });

  it('returns 404 structured JSON for unknown routes', async () => {
    const { baseUrl } = await startTestServer();
    const response = await fetch(`${baseUrl}/api/v1/unknown-endpoint`);
    const body = await response.json();

    assert.equal(response.status, 404);
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'NOT_FOUND');
    assert.match(body.error.message, /Route not found/);
    assert.ok(body.timestamp);
  });

  it('returns 400 structured JSON for malformed JSON payloads', async () => {
    const { baseUrl } = await startTestServer();
    const response = await fetch(`${baseUrl}/api/v1/health`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"broken": ',
    });
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'INVALID_JSON');
  });

  it('handles unexpected internal errors safely via centralized error middleware', () => {
    const errorHandler = createErrorHandler({ nodeEnv: 'production' });
    const unexpectedError = new Error('Sensitive internal failure detail');

    let statusCode = null;
    let payload = null;
    const mockRes = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(body) {
        payload = body;
        return this;
      },
    };

    errorHandler(unexpectedError, {}, mockRes, () => {});

    assert.equal(statusCode, 500);
    assert.equal(payload.success, false);
    assert.equal(payload.error.code, 'INTERNAL_SERVER_ERROR');
    assert.equal(payload.error.message, 'An unexpected internal error occurred.');
  });
});

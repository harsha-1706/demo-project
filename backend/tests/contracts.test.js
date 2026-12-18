import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..');

const openApiSpec = JSON.parse(
  fs.readFileSync(path.join(backendRoot, 'docs', 'openapi.json'), 'utf8'),
);
const postmanCollection = JSON.parse(
  fs.readFileSync(
    path.join(backendRoot, 'postman', 'TrafficPulse_Mobility_Demo_API.postman_collection.json'),
    'utf8',
  ),
);
const postmanEnvRaw = fs.readFileSync(
  path.join(backendRoot, 'postman', 'TrafficPulse_Local.postman_environment.example.json'),
  'utf8',
);
const postmanEnv = JSON.parse(postmanEnvRaw);

let activeServer = null;

function createContractMockClient() {
  return {
    from() {
      const chain = {
        select() { return chain; },
        eq() { return chain; },
        in() { return chain; },
        is() { return chain; },
        not() { return chain; },
        gte() { return chain; },
        lte() { return chain; },
        order() { return chain; },
        async maybeSingle() { return { data: null, error: null }; },
        async limit() { return { data: [], error: null }; },
        then(resolve) { return Promise.resolve({ data: [], error: null }).then(resolve); },
      };
      return chain;
    },
    async rpc() {
      return { data: {}, error: null };
    },
  };
}

async function startServer() {
  const config = loadEnv({ NODE_ENV: 'test' });
  const app = createApp(config, { supabaseClient: createContractMockClient() });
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

describe('OpenAPI 3.1 Specification & Express Route Contract Verification', () => {
  it('defines valid OpenAPI 3.1 metadata and all 23 implemented API routes', () => {
    assert.equal(openApiSpec.openapi, '3.1.0');
    assert.equal(openApiSpec.info.title, 'TrafficPulse Mobility Demo API');
    const routeCount = Object.values(openApiSpec.paths).reduce(
      (sum, methods) => sum + Object.keys(methods).length,
      0,
    );
    assert.equal(routeCount, 23);
  });

  it('mounts every OpenAPI path and method on the Express app without 404 Route not found', async () => {
    const baseUrl = await startServer();
    const sampleUuid = '11111111-1111-4111-8111-111111111111';

    for (const [openApiPath, operations] of Object.entries(openApiSpec.paths)) {
      const resolvedPath = openApiPath
        .replace('{id}', sampleUuid)
        .replace('{junctionId}', sampleUuid);
      for (const method of Object.keys(operations)) {
        const res = await fetch(`${baseUrl}${resolvedPath}`, {
          method: method.toUpperCase(),
          headers: method === 'post' ? { 'Content-Type': 'application/json' } : {},
          body: method === 'post' ? JSON.stringify({}) : undefined,
        });
        const body = await res.json();

        // A mounted route either succeeds or fails domain validation/lookup (never generic unmatched-route 404)
        assert.notEqual(
          body?.error?.message,
          `Route not found: ${method.toUpperCase()} ${resolvedPath}`,
          `Unmounted route: ${method.toUpperCase()} ${resolvedPath}`,
        );
      }
    }
  });

  it('enforces consistent limit validation (400 INVALID_LIMIT) on GET /api/v1/forecasts', async () => {
    const baseUrl = await startServer();
    const res = await fetch(`${baseUrl}/api/v1/forecasts?limit=600`);
    const body = await res.json();

    assert.equal(res.status, 400);
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'INVALID_LIMIT');
  });
});

describe('Postman Collection & Environment Validation', () => {
  it('contains all 8 organized folders and valid test scripts', () => {
    assert.equal(postmanCollection.info.name, 'TrafficPulse Mobility Demo API');
    assert.equal(postmanCollection.item.length, 8);

    const expectedFolders = [
      '1. Health & Connectivity',
      '2. Vehicle Categories',
      '3. Junction Network',
      '4. Simulation',
      '5. Traffic Analytics',
      '6. Forecast Generation',
      '7. Forecast Queries',
      '8. Forecast Comparison',
    ];
    assert.deepEqual(
      postmanCollection.item.map((f) => f.name),
      expectedFolders,
    );

    let totalRequests = 0;
    for (const folder of postmanCollection.item) {
      assert.ok(Array.isArray(folder.item) && folder.item.length > 0);
      for (const reqItem of folder.item) {
        totalRequests += 1;
        const testEvents = (reqItem.event || []).filter((e) => e.listen === 'test');
        assert.ok(testEvents.length > 0, `Missing test script on ${reqItem.name}`);
      }
    }
    assert.equal(totalRequests, 19);
  });

  it('includes required environment variables and zero secrets', () => {
    const keys = postmanEnv.values.map((v) => v.key);
    for (const requiredKey of [
      'baseUrl',
      'junctionId',
      'scenarioId',
      'forecastId',
      'startTimestamp',
      'endTimestamp',
    ]) {
      assert.ok(keys.includes(requiredKey), `Missing Postman env key: ${requiredKey}`);
    }

    const baseUrlEntry = postmanEnv.values.find((v) => v.key === 'baseUrl');
    assert.equal(baseUrlEntry.value, 'http://localhost:5000');

    const collectionRaw = JSON.stringify(postmanCollection);
    assert.equal(/service_role|eyJ[A-Za-z0-9_-]{10,}|sbp_/.test(collectionRaw), false);
    assert.equal(/service_role|eyJ[A-Za-z0-9_-]{10,}|sbp_/.test(postmanEnvRaw), false);
  });
});

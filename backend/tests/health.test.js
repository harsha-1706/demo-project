import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import { createErrorHandler } from '../src/middleware/error.middleware.js';

let activeServer = null;

async function startTestServer(envOverrides = {}) {
  const config = loadEnv({ NODE_ENV: 'test', ...envOverrides });
  const app = createApp(config);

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

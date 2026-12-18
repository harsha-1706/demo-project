import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadEnv } from '../src/config/env.js';

describe('Environment configuration validation', () => {
  it('applies safe defaults when optional variables are omitted', () => {
    const config = loadEnv({});

    assert.equal(config.nodeEnv, 'development');
    assert.equal(config.port, 5000);
    assert.deepEqual(config.corsOrigins, [
      'http://localhost:3000',
      'http://localhost:3100',
      'http://localhost:5173',
    ]);
    assert.equal(config.supabaseUrl, null);
    assert.equal(config.supabaseServiceRoleKey, null);
    assert.equal(config.supabaseConfigured, false);
  });

  it('parses valid explicit configuration', () => {
    const config = loadEnv({
      NODE_ENV: 'production',
      PORT: '8080',
      CORS_ORIGIN: 'http://localhost:5173, https://trafficpulse.example.com',
      SUPABASE_URL: 'https://bcvseouobwiuuocqgkng.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'test-placeholder-service-key',
    });

    assert.equal(config.nodeEnv, 'production');
    assert.equal(config.port, 8080);
    assert.deepEqual(config.corsOrigins, [
      'http://localhost:5173',
      'https://trafficpulse.example.com',
    ]);
    assert.equal(config.supabaseUrl, 'https://bcvseouobwiuuocqgkng.supabase.co');
    assert.equal(config.supabaseConfigured, true);
  });

  it('rejects invalid PORT values', () => {
    assert.throws(() => loadEnv({ PORT: 'abc' }), /Invalid PORT/);
    assert.throws(() => loadEnv({ PORT: '0' }), /Invalid PORT/);
    assert.throws(() => loadEnv({ PORT: '65536' }), /Invalid PORT/);
  });

  it('rejects unsupported NODE_ENV values', () => {
    assert.throws(() => loadEnv({ NODE_ENV: 'staging' }), /Invalid NODE_ENV/);
  });

  it('rejects invalid SUPABASE_URL values', () => {
    assert.throws(() => loadEnv({ SUPABASE_URL: 'not-a-valid-url' }), /Invalid SUPABASE_URL/);
    assert.throws(() => loadEnv({ SUPABASE_URL: 'ftp://example.com' }), /Protocol must be http: or https:/);
  });

  it('throws when required Supabase variables are missing and requireSupabase is true', () => {
    assert.throws(
      () => loadEnv({}, { requireSupabase: true }),
      /Missing required Supabase configuration variable\(s\): SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY/,
    );
    assert.throws(
      () =>
        loadEnv(
          { SUPABASE_URL: 'https://bcvseouobwiuuocqgkng.supabase.co' },
          { requireSupabase: true },
        ),
      /Missing required Supabase configuration variable\(s\): SUPABASE_SERVICE_ROLE_KEY/,
    );
  });
});

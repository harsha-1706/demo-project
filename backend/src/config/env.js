import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const VALID_NODE_ENVS = new Set(['development', 'test', 'production']);
const DEFAULT_PORT = 5000;
const DEFAULT_CORS_ORIGIN = 'http://localhost:3000,http://localhost:3100,http://localhost:5173';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRootDir = path.resolve(__dirname, '..', '..');

/**
 * Loads .env from backend/ if present without overwriting already-set env vars.
 */
export function loadDotenvFile() {
  const envPath = path.join(backendRootDir, '.env');
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath, override: false });
  }
}

/**
 * Parses and validates backend runtime environment configuration.
 *
 * @param {Record<string, string | undefined>} envSource
 * @param {{ requireSupabase?: boolean }} [options]
 */
export function loadEnv(envSource = process.env, options = {}) {
  const { requireSupabase = false } = options;

  const nodeEnv = (envSource.NODE_ENV || 'development').trim();
  if (!VALID_NODE_ENVS.has(nodeEnv)) {
    throw new Error(
      `Invalid NODE_ENV "${nodeEnv}". Expected one of: ${Array.from(VALID_NODE_ENVS).join(', ')}.`,
    );
  }

  const rawPort = envSource.PORT;
  let port = DEFAULT_PORT;
  if (rawPort !== undefined && String(rawPort).trim() !== '') {
    const trimmedPort = String(rawPort).trim();
    if (!/^\d+$/.test(trimmedPort)) {
      throw new Error(`Invalid PORT "${rawPort}". Expected an integer between 1 and 65535.`);
    }
    port = Number(trimmedPort);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error(`Invalid PORT "${rawPort}". Expected an integer between 1 and 65535.`);
    }
  }

  const rawCorsOrigin = (envSource.CORS_ORIGIN || DEFAULT_CORS_ORIGIN).trim();
  const corsOrigins = rawCorsOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (corsOrigins.length === 0) {
    throw new Error('Invalid CORS_ORIGIN. Provide at least one valid origin.');
  }

  const supabaseUrl = (envSource.SUPABASE_URL ?? '').trim();
  if (supabaseUrl) {
    let parsedUrl;
    try {
      parsedUrl = new URL(supabaseUrl);
    } catch {
      throw new Error(`Invalid SUPABASE_URL "${supabaseUrl}". Expected a valid HTTP/HTTPS URL.`);
    }
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      throw new Error(
        `Invalid SUPABASE_URL "${supabaseUrl}". Protocol must be http: or https:.`,
      );
    }
  }

  const supabaseServiceRoleKey = (envSource.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();

  if (requireSupabase) {
    const missing = [];
    if (!supabaseUrl) missing.push('SUPABASE_URL');
    if (!supabaseServiceRoleKey) missing.push('SUPABASE_SERVICE_ROLE_KEY');
    if (missing.length > 0) {
      throw new Error(
        `Missing required Supabase configuration variable(s): ${missing.join(', ')}.`,
      );
    }
  }

  return Object.freeze({
    nodeEnv,
    port,
    corsOrigins,
    supabaseUrl: supabaseUrl || null,
    supabaseServiceRoleKey: supabaseServiceRoleKey || null,
    supabaseConfigured: Boolean(supabaseUrl && supabaseServiceRoleKey),
  });
}

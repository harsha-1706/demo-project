import { createApp } from './app.js';
import { loadDotenvFile, loadEnv } from './config/env.js';

loadDotenvFile();

const config = loadEnv(process.env, { requireSupabase: false });
const app = createApp(config);

const server = app.listen(config.port, () => {
  console.info(
    `[trafficpulse-backend] Listening on http://localhost:${config.port} (env=${config.nodeEnv})`,
  );
  if (!config.supabaseConfigured) {
    console.warn(
      '[trafficpulse-backend] SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not fully configured locally (expected before Phase 4.2).',
    );
  }
});

function shutdown(signal) {
  console.info(`[trafficpulse-backend] Received ${signal}, shutting down HTTP server...`);
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

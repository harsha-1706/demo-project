# TrafficPulse Zero-Budget Cloud Deployment & Recovery Guide

**Project:** TrafficPulse (Team TRINETRA-X · YUGMORA '26 · Mobility Tech)  
**Total Hosting Budget:** ₹0 (Free Tiers Only)

> **Data Transparency Disclaimer:** TrafficPulse currently operates on synthetic traffic observations (`isSimulated: true`, `dataSource: "simulated"`) and a statistical short-term baseline forecasting engine (`isPredicted: true`, `isSimulatedBasis: true`) inspired by the Bengaluru Mobility Challenge 2024. It does not process live CCTV streams or report verified real-world authority measurements.

---

## 1. Hosting Architecture & Production URLs

| Tier | Provider (Plan) | Root Directory | Production URL | Cost |
| --- | --- | --- | --- | --- |
| **Frontend** | Vercel (`Hobby` / Free) | `apps/web` | https://trafficpulse-web.vercel.app | ₹0 |
| **Backend REST API** | Vercel (`Hobby` / Free Serverless Express) | `backend` | https://trafficpulse-api.vercel.app | ₹0 |
| **Database** | Supabase (`Free` PostgreSQL) | `supabase` | `https://bcvseouobwiuuocqgkng.supabase.co` | ₹0 |

### Verified Public Health Endpoints
- **Express Liveness:** `GET https://trafficpulse-api.vercel.app/api/v1/health`
- **Supabase Read-Only DB Health:** `GET https://trafficpulse-api.vercel.app/api/v1/health/database`

### Architecture & Security Boundary
- All database access flows strictly as: `Browser (Vercel Next.js)` → `HTTPS REST API (Vercel Express)` → `Supabase PostgreSQL`.
- Row Level Security (RLS) remains enabled (`default-deny` for public/anon roles) on all 7 PostgreSQL tables (`junctions`, `vehicle_categories`, `simulation_scenarios`, `traffic_observations`, `observation_vehicle_counts`, `turning_movements`, `traffic_forecasts`).
- Only `trafficpulse-api` (backend server-side runtime) holds `SUPABASE_SERVICE_ROLE_KEY`. The frontend has zero direct database credentials or `SUPABASE_*` variables.
- Backend `CORS_ORIGIN` in production is explicitly scoped to `https://trafficpulse-web.vercel.app`.

---

## 2. Environment Variables (Names Only)

Never commit `.env`, `.env.local`, or secret keys to Git. Configure values exclusively in Vercel Project Environment Variables (with `SUPABASE_SERVICE_ROLE_KEY` stored as Sensitive/Secret).

### Backend Project (`trafficpulse-api` · root `backend`)
| Variable | Environment | Required | Value / Purpose |
| --- | --- | --- | --- |
| `NODE_ENV` | Production | Yes | `production` |
| `CORS_ORIGIN` | Production | Yes | `https://trafficpulse-web.vercel.app` |
| `SUPABASE_URL` | Production | Yes | `https://bcvseouobwiuuocqgkng.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Production (Sensitive) | Yes | Server-side Supabase service-role key (never exposed to browser) |
| `AI_EXPLANATION_PROVIDER` | Production (Optional) | No | `auto` (default) \| `gemini` \| `groq` \| `none` |
| `GEMINI_API_KEY` | Production (Sensitive, Optional) | No | Optional free-tier Google Gemini API key (server-side only; falls back to deterministic analytics if unset) |
| `GROQ_API_KEY` | Production (Sensitive, Optional) | No | Optional free-tier Groq API key (server-side only; falls back to deterministic analytics if unset) |

### Frontend Project (`trafficpulse-web` · root `apps/web`)
| Variable | Environment | Required | Value / Purpose |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_API_BASE_URL` | Production, Preview | Yes | `https://trafficpulse-api.vercel.app/api/v1` |

---

## 3. Deployment & Redeployment Procedures

Ensure you are authenticated with Vercel CLI (`npx vercel whoami`) on the zero-cost `Hobby` account. Notice `main` only carries the initial governance commit until promoted via `develop`, so production deployments are issued directly from the verified `develop` / `harsha-backend` snapshot rather than auto-deploying `main`.

### Deploy / Redeploy Backend (`trafficpulse-api`)
```powershell
# Inspect excluded files before upload (.env must be ignored; src/ai/artifacts/traffic_ml_model_v1.json is bundled via backend/vercel.json)
npx vercel deploy ./backend --project trafficpulse-api --dry --json

# Deploy Express serverless entry (backend/api/index.js + backend/vercel.json)
npx vercel deploy ./backend --project trafficpulse-api --prod --yes --logs
```

> **Verified Phase 11 Deployment Snapshot (`develop` commit `ceab688965e773ad6b7af1900fb0291bbc8f0223`):**
> - Backend: `dpl_6GJSpr9SSwNiukmg4EpF2Um2sCh5` (`● Ready`, `https://trafficpulse-api.vercel.app`)
> - Frontend: `dpl_6Wqzvno6SfC3twbpaw4ppaYEJrxS` (`● Ready`, `https://trafficpulse-web.vercel.app`)

### Deploy / Redeploy Frontend (`trafficpulse-web`)
```powershell
# Ensure Next.js preset is active
npx vercel project update trafficpulse-web --framework nextjs

# Deploy Next.js 16.5.2 (pnpm) production build
npx vercel deploy ./apps/web --project trafficpulse-web --prod --yes --logs
```

### Alternative Node.js Server Hosting (Render Free / Local)
`backend/src/server.js` and `npm --prefix backend start` remain untouched and compatible with any persistent Node host (e.g., Render Free Web Service with Root Directory `backend`, Build Command `npm install`, Start Command `npm start`, `PORT` auto-injected, plus `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `NODE_ENV=production`, `CORS_ORIGIN`). Note that Render Free sleeps after 15 minutes of inactivity (~30–50s wake latency), whereas Vercel Hobby serverless Express keeps `backend/api/index.js` isolated per request without long sleep cycles.

---

## 4. Free-Tier Limitations & Operational Notes

- **No 24/7 SLA:** Vercel Hobby, Supabase Free, and GitHub Free are zero-cost tiers with fair-use quotas (Vercel Hobby bandwidth/invocation limits, up to 300s max execution / 120s HTTP gateway ceiling; Supabase Free database inactivity pause after extended zero-activity periods on unused projects).
- **Cold Starts & Transient Failures:** Serverless cold starts may add ~200–800ms on first hit after idle periods. Both `LandingPageView` and `useApiResource` show non-blocking loading indicators, display honest `"Static Preview (Start API for Live Data)"` / error banners without fabricated counts if the API is unreachable, and provide manual `Retry API Request` controls (`onRetry`) without aggressive polling loops.
- **Map Tiles:** `CorridorLeafletMap` loads OpenStreetMap raster tiles directly in the browser and falls back cleanly to a coordinate notice if external tile servers are unreachable.
- **No Paid Upgrades:** Do not enable paid Vercel add-ons (`speed-insights-plus`, `password-protection`, `priority`), Pro upgrades, or paid uptime monitors.

---

## 5. Local Backup Procedure (Hackathon Recovery)

If cloud hosting, internet access to Vercel, or Wi-Fi rate limits disrupt live judging, run the complete local backup stack connected to Supabase (or verified offline local build):

### Prerequisites
- `backend/.env` present locally (gitignored) with `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `PORT=5000`, `CORS_ORIGIN=http://localhost:3100,http://localhost:3000`.
- `apps/web/.env.local` present locally (gitignored) with `NEXT_PUBLIC_API_BASE_URL=http://localhost:5000/api/v1`.

### Start Local Backend & Frontend
```powershell
# Terminal 1 — Start Express REST API on http://localhost:5000
npm --prefix backend start

# Terminal 2 — Build (if needed) and start Next.js production server on http://localhost:3100
corepack pnpm --dir apps/web run build
corepack pnpm --dir apps/web exec next start -p 3100
```

### Verify Local Health & Automated Suite
```powershell
Invoke-RestMethod http://localhost:5000/api/v1/health/database
npm --prefix backend test
node --test apps/web/tests/ai-predictor-helpers.test.mjs
python -m unittest discover -s ml -p "test_*.py" -v
corepack pnpm --dir apps/web run typecheck
corepack pnpm --dir apps/web run lint
```

---

## 6. Troubleshooting

| Symptom | Likely Cause | Fix |
| --- | --- | --- |
| `CORS error` from `trafficpulse-web` | `CORS_ORIGIN` on `trafficpulse-api` missing exact frontend origin | Run `npx vercel env add CORS_ORIGIN --project trafficpulse-api --environment production --value "https://trafficpulse-web.vercel.app" --force --yes` and redeploy backend |
| Frontend requests `http://localhost:5000` | `NEXT_PUBLIC_API_BASE_URL` missing or stale at Next build time | Set `NEXT_PUBLIC_API_BASE_URL=https://trafficpulse-api.vercel.app/api/v1` on `trafficpulse-web` and redeploy frontend (`--prod`) |
| `503 DATABASE_UNREACHABLE` or `DATABASE_NOT_CONFIGURED` | Supabase free project paused or missing `SUPABASE_*` vars | Check Supabase project dashboard (`bcvseouobwiuuocqgkng`) resume status; re-verify `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in Vercel env |
| `500` on backend Vercel route | ESM entrypoint or dependency issue | Inspect logs via `npx vercel inspect <deployment-url>` and run `npm --prefix backend test` locally |

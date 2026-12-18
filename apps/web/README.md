# TrafficPulse Web Frontend (`apps/web`)

Next.js `16.5.2` (App Router + Turbopack) + TypeScript mobility analytics dashboard for **TrafficPulse** (Team **TRINETRA-X** · YUGMORA '26), deployed to Vercel Hobby Free at https://trafficpulse-web.vercel.app.

> **Security & Provenance Rules:** Never connect directly to Supabase or place `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, or `GROQ_API_KEY` in `apps/web` or `NEXT_PUBLIC_*` environment variables. All database and AI requests go through the Express REST API, and all views preserve `Simulated` and `Predicted (Simulated Basis)` disclosures.

---

## Implemented Routes (7 Pages)
1. `/` — Mobility Control Tower Landing Page with live Express REST snapshot preview (`LandingPageView.tsx`)
2. `/dashboard` — Control Tower Overview (`OperationalStatusStrip`, compact KPI cards + sparkline, Leaflet corridor map + keyboard pills, prioritized `Congestion Watchlist`, 7-class horizontal bars)
3. `/junctions` — Interactive Geographic Explorer, ranking table, and node detail inspector (`JunctionMonitoringView.tsx`)
4. `/analytics` — IST historical time-series, peak hours, heatmap, equivalent-period comparison, and paginated table (`TrafficAnalyticsView.tsx`)
5. `/turning-patterns` — Approach `left` / `straight` / `right` SVG schematics and turning bars (`TurningPatternsView.tsx`)
6. `/forecasting` — Statistical short-term forecast engine (`ForecastingView.tsx`) **plus** Experimental AI Traffic Predictor & Grounded Explanation (`AiTrafficPredictorPanel.tsx`)
7. `/simulation` — Simulation generator (`409` duplicate guard) and read-only `1x`/`2x`/`4x` playback (`SimulationView.tsx`)

---

## Key Frontend Modules
- `src/lib/api-client.ts` — Centralized `fetch` client reading `NEXT_PUBLIC_API_BASE_URL` (defaults to `http://localhost:5000/api/v1` locally; set to `https://trafficpulse-api.vercel.app/api/v1` on Vercel)
- `src/lib/ai-predictor-helpers.ts` — Builds `POST /api/v1/ai/predict` payloads; omits `startTimestamp` by default so the backend resolves each junction's latest completed observation rather than using a global end timestamp
- `src/lib/use-api-resource.ts` — Abort-safe client loader with loading/refresh/error/retry states
- `src/components/maps/CorridorLeafletMap.tsx` — Client-only Leaflet `1.9.4` + OpenStreetMap map with `relative z-0` stacking isolation and tile-failure fallback
- `src/components/motion/MotionPrimitives.tsx` — Reduced-motion-safe `IntersectionObserver` scroll animations

---

## Environment & Scripts
Copy `.env.example` to `apps/web/.env.local` for local development:
```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:5000/api/v1
```

```powershell
corepack pnpm --dir apps/web install
corepack pnpm --dir apps/web run dev -- -p 3100
corepack pnpm --dir apps/web run typecheck
corepack pnpm --dir apps/web run lint
corepack pnpm --dir apps/web run build
node --test apps/web/tests/ai-predictor-helpers.test.mjs
```

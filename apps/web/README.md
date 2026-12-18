# TrafficPulse Web Frontend (`apps/web`)

Next.js `16.5.2` (App Router + Turbopack) + TypeScript mobility analytics dashboard for **TrafficPulse** (Team **TRINETRA-X** · YUGMORA '26).

> **Data Provenance Rule:** Never connect directly to Supabase or embed service-role secrets in `apps/web` or `NEXT_PUBLIC_*`. All traffic data flows through the Express REST API and clearly distinguishes synthetic observations (`Simulated`) from forecasts (`Predicted (Simulated Basis)`).

## Implemented Routes
- `/` — Landing page & live REST preview (`LandingPageView.tsx`)
- `/dashboard` — Control Tower overview, Leaflet corridor map & Watchlist (`OverviewDashboard.tsx`)
- `/junctions` — Interactive junction explorer & congestion breakdown (`JunctionMonitoringView.tsx`)
- `/analytics` — IST historical time-series, heatmap & period comparison (`TrafficAnalyticsView.tsx`)
- `/turning-patterns` — Approach turning schematics & movement shares (`TurningPatternsView.tsx`)
- `/forecasting` — Statistical short-term forecast engine (`ForecastingView.tsx`)
- `/simulation` — Simulation generator & read-only `1x`/`2x`/`4x` playback (`SimulationView.tsx`)

## Key Modules (`src/`)
- `src/lib/api-client.ts` — Centralized `fetch` REST client reading `NEXT_PUBLIC_API_BASE_URL` (defaults to `http://localhost:5000/api/v1` for local dev)
- `src/lib/use-api-resource.ts` — Abort-safe client resource loader with loading/refresh/error/retry handling
- `src/components/maps/CorridorLeafletMap.tsx` — Client-only Leaflet + OpenStreetMap map with `relative z-0` stacking isolation and tile error fallback
- `src/components/motion/MotionPrimitives.tsx` — Reduced-motion-aware `ScrollReveal` primitives

## Environment Configuration
Copy `.env.example` to `apps/web/.env.local` for local development:
```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:5000/api/v1
```

## Scripts & Verification
```bash
corepack pnpm --dir apps/web install
corepack pnpm --dir apps/web run dev -- -p 3100
corepack pnpm --dir apps/web run typecheck
corepack pnpm --dir apps/web run lint
corepack pnpm --dir apps/web run build
```

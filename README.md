# TrafficPulse — Frontend Dashboard Branch (`nihal-frontend`)

**TrafficPulse** is an independent **Mobility Tech** traffic analytics platform created by Team **TRINETRA-X** (YUGMORA '26), inspired by the Bengaluru Mobility Challenge 2024.

> **Branch Scope (`nihal-frontend`):** Reflects Frontend Integration and UI/UX milestones through **FE-08.2** (PR #5: Premium Mobility Control Tower redesign, Leaflet/OpenStreetMap geographic explorer, and full 7-route Next.js integration against the 18-endpoint Express REST API). Production Vercel configuration (PR #6) and the Experimental AI Traffic Predictor module (PR #7) were subsequently integrated onto `develop`.

## Integrated Live Production Deployment (from `develop`)
- **Frontend:** https://trafficpulse-web.vercel.app
- **Backend API:** https://trafficpulse-api.vercel.app

## Frontend Routes Implemented on This Branch
1. `/` — Mobility Control Tower Landing Page with live REST API status preview (`"Live Backend Connected"` or graceful static offline fallback)
2. `/dashboard` — Control Tower Overview (`OperationalStatusStrip`, compact KPI cards with sparkline, Leaflet corridor map + keyboard junction pills, prioritized `Congestion Watchlist`, 7-class horizontal vehicle bar chart)
3. `/junctions` — Interactive Geographic Explorer, searchable junction ranking table, capacity comparison, and scoped detail inspector
4. `/analytics` — IST-aligned Historical Traffic Analytics (custom date range filters, dataset presets, 7-category filters, peak-hour analysis, congestion heatmap, equivalent-period comparison, paginated table)
5. `/turning-patterns` — Directional movement distribution (`left`, `straight`, `right`) and SVG intersection schematic
6. `/forecasting` — Statistical short-term forecast engine (`weighted_diurnal_trend_v1`, `15–120m` horizons, confidence interval bands, MAE/RMSE/MAPE evaluation)
7. `/simulation` — Synthetic traffic scenario generator (`409 Conflict` duplicate guard) and read-only timeline playback (`1x` / `2x` / `4x` speed)

## Technology Stack on This Branch
- **Frontend:** Next.js `16.5.2` (App Router, Turbopack), React `19.3.1`, TypeScript `5`, Tailwind CSS `4`, Leaflet `1.9.4`, Recharts `3.11.3`, Framer Motion `15` (`IntersectionObserver` `ScrollReveal` with reduced-motion support)
- **Backend & Database (`develop` baseline synced through PR #2):** Node.js, Express `4.21.2`, Supabase PostgreSQL (`@supabase/supabase-js`)
- **Security & Provenance:** Strictly accesses the database through the Express REST API (`NEXT_PUBLIC_API_BASE_URL`); zero Supabase service-role credentials appear in browser code. All data is explicitly disclosed as simulated/predicted demo data.

## Local Setup & Verification
```bash
# Terminal 1 — Express REST API (port 5000)
npm --prefix backend install
npm --prefix backend start

# Terminal 2 — Next.js Frontend (port 3100)
corepack pnpm --dir apps/web install
corepack pnpm --dir apps/web run dev -- -p 3100

# Verification checks
corepack pnpm --dir apps/web run typecheck
corepack pnpm --dir apps/web run lint
corepack pnpm --dir apps/web run build
npm --prefix backend test
```

## Documentation Links
- [apps/web/README.md](apps/web/README.md) — Frontend module documentation
- [docs/frontend-progress.md](docs/frontend-progress.md) — Detailed frontend UI/UX milestones (`FE-04R` through `FE-08.2`)
- [backend/docs/FRONTEND_INTEGRATION_GUIDE.md](backend/docs/FRONTEND_INTEGRATION_GUIDE.md) — REST API integration guide
- [DATABASE_DESIGN.md](DATABASE_DESIGN.md) | [ARCHITECTURE.md](ARCHITECTURE.md) | [CONTRIBUTING.md](CONTRIBUTING.md)

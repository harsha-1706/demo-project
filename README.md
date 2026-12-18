# TrafficPulse

**TrafficPulse** is an independent **Mobility Tech** traffic analytics, simulation, statistical forecasting, ML prediction, and AI-assisted explanation platform built by **Team TRINETRA-X** for **YUGMORA '26**.

> **Data Transparency Notice:** TrafficPulse operates on structured synthetic traffic observations (`isSimulated: true`, `dataSource: "simulated"`) and short-term baseline/ML predictions (`isPredicted: true`) inspired by the **Bengaluru Mobility Challenge 2024**. It does not ingest live CCTV footage or verified Bengaluru authority sensor feeds, and synthetic evaluation metrics must not be presented as validated real-world prediction accuracy.

---

## Live Production Deployment (Zero-Budget Free Tiers)
- **Frontend (Vercel Hobby):** https://trafficpulse-web.vercel.app
- **Backend REST API (Vercel Hobby):** https://trafficpulse-api.vercel.app (`API Base: https://trafficpulse-api.vercel.app/api/v1`)
- **Backend Liveness:** https://trafficpulse-api.vercel.app/api/v1/health
- **Database Health (Supabase Free):** https://trafficpulse-api.vercel.app/api/v1/health/database
- **AI Evaluation Metrics:** https://trafficpulse-api.vercel.app/api/v1/ai/model/evaluation

---

## Implemented Platform Capabilities

### Frontend (`apps/web/` — 7 Routes)
- **`/`** — Mobility Control Tower Landing Page with live REST preview (`Live Backend Connected` / honest offline fallback) and reduced-motion-safe `ScrollReveal` sections
- **`/dashboard`** — Corridor Control Tower (`OperationalStatusStrip`, KPI cards with sparkline, Leaflet + OpenStreetMap corridor map with 10 interactive markers & keyboard pills, prioritized `Congestion Watchlist`, and 7-class vehicle bar breakdown)
- **`/junctions`** — Geographic Junction Explorer, searchable ranking table, capacity comparison, and scoped node inspector
- **`/analytics`** — IST-aligned Historical Traffic Analytics (custom date filters, 7-category filtering, peak-hour charts, congestion heatmap, equivalent-period comparison, paginated observation table)
- **`/turning-patterns`** — Intersection `left` / `straight` / `right` turning movement schematics and proportional bars
- **`/forecasting`** — Statistical short-term forecast engine (`weighted_diurnal_trend_v1`, `15–120m`) **plus** the Experimental **AI Traffic Predictor** (`traffic_ml_model_v1` Ridge Regression, per-junction auto origin, `Midpoint` backtesting, and grounded AI explanations)
- **`/simulation`** — Synthetic scenario generator (`409` duplicate-window protection) and read-only `1x`/`2x`/`4x` timeline playback (`Play`/`Pause`/`Reset`)

### Backend & ML/AI (`backend/` & `ml/` — 23 REST Endpoints)
- Modular Express `4.21.2` REST architecture (`routes -> controllers -> services -> repositories -> Supabase`), OpenAPI `3.1.0` specification, Postman collection, and Vercel serverless entry ([backend/api/index.js](backend/api/index.js))
- Offline Python 3.10+ ML training pipeline (`ml/train_and_evaluate.py`, stdlib `ml/pure_ml.py`) with 5-fold chronological CV exporting `backend/src/ai/artifacts/traffic_ml_model_v1.json` for fast in-process Node.js inference
- Grounded AI explanation service (`backend/src/ai/llm-explainer.js`) operating cleanly on deterministic analytics fallback (`deterministic_analytics`, `₹0`) with optional server-side `GEMINI_API_KEY` / `GROQ_API_KEY` support

### Database (`supabase/` — 7 Relational Tables, 4 Migrations, RLS)
- `junctions`, `vehicle_categories`, `simulation_scenarios`, `traffic_observations`, `observation_vehicle_counts`, `turning_movements`, and `traffic_forecasts`
- 8 PostgreSQL RPCs (`20261217000200`–`400`, `SECURITY INVOKER`, `service_role`-only) and Row Level Security (`ENABLE ROW LEVEL SECURITY`) with `default-deny` for `anon`/`authenticated`

---

## Verified Technology Stack
| Layer | Technology |
| --- | --- |
| **Frontend** | Next.js `16.5.2`, React `19.3.1`, TypeScript `5`, Tailwind CSS `4`, Leaflet `1.9.4`, Recharts `3.11.3`, Framer Motion `15` |
| **Backend API** | Node.js (v20+; verified v24.21.0), Express `4.21.2`, `@supabase/supabase-js` `2.120.1`, `helmet` `8.0.0`, `cors` `2.8.5` |
| **Database** | Supabase PostgreSQL (`bcvseouobwiuuocqgkng`, RLS enabled, 4 SQL migrations + seed) |
| **ML / AI** | Python 3 stdlib offline trainer (`ml/pure_ml.py`), JSON Ridge Regression model running in Express, grounded explainer |
| **Hosting & CI** | Vercel Hobby (`trafficpulse-web`, `trafficpulse-api`), Supabase Free, GitHub Actions (`₹0` total cost) |

---

## Team & Branch Ownership
| Member | Role | Assigned Branch(es) |
| --- | --- | --- |
| **Harsha** (`@harsha-1706`) | Repository Owner, Backend & Database | `harsha-backend`, `harsha-database` |
| **Nihal** (`@kandikatlanihal0-dotcom`) | Frontend Dashboard & UI/UX | `nihal-frontend` |
| **Vishwa** (`@25211a05m8-wq`) | ML Training Pipeline & AI Explanation | `vishwa-ml-llm-automation` |

---

## Local Quick Start & Verification
```powershell
# 1. Start Express REST API (requires local backend/.env; port 5000)
npm --prefix backend install
npm --prefix backend start

# 2. Start Next.js Frontend (apps/web/.env.local -> NEXT_PUBLIC_API_BASE_URL=http://localhost:5000/api/v1)
corepack pnpm --dir apps/web install
corepack pnpm --dir apps/web run dev -- -p 3100

# 3. Run Automated Verification Suites
npm --prefix backend test                                      # 76/76 passed across 19 suites
node --test apps/web/tests/ai-predictor-helpers.test.mjs       # 5/5 passed
python -m unittest discover -s ml -p "test_*.py" -v            # 3/3 passed
corepack pnpm --dir apps/web run typecheck                     # 0 errors
corepack pnpm --dir apps/web run lint                          # 0 errors
corepack pnpm --dir apps/web run build                         # Production build OK
```

---

## Documentation Index
- [ARCHITECTURE.md](ARCHITECTURE.md) — System architecture, data flows, and deployment topology
- [DATABASE_DESIGN.md](DATABASE_DESIGN.md) — Relational schema blueprint, ER diagram, and normalization rationale
- [backend/README.md](backend/README.md) — Backend architecture, 23 REST endpoints, and OpenAPI/Postman docs
- [backend/docs/FRONTEND_INTEGRATION_GUIDE.md](backend/docs/FRONTEND_INTEGRATION_GUIDE.md) — Frontend REST API contract guide
- [apps/web/README.md](apps/web/README.md) — Frontend dashboard routes and UI structure
- [ml/README.md](ml/README.md) — Offline ML training, chronological CV, and serialized inference
- [supabase/README.md](supabase/README.md) — Database migrations, seed data, and RLS security
- [DEPLOYMENT.md](DEPLOYMENT.md) — Vercel Hobby deployment, recovery, and troubleshooting runbook
- [TESTING.md](TESTING.md) — Automated suites, browser QA, and production verification results
- [docs/TECHNICAL_SPEC_AND_HANDOVER.md](docs/TECHNICAL_SPEC_AND_HANDOVER.md) — Problem Statement, SRS/SDD/Test Plan addendum, tech stack, and hackathon handover guide
- [CONTRIBUTING.md](CONTRIBUTING.md) | [BRANCHING_STRATEGY.md](BRANCHING_STRATEGY.md) | [HACKATHON_WORKFLOW.md](HACKATHON_WORKFLOW.md)

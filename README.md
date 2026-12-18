# TrafficPulse — Database Engineering Branch (`harsha-database`)

**TrafficPulse** is an independent **Mobility Tech** traffic analytics demo platform built by Team **TRINETRA-X** (YUGMORA '26), inspired by the Bengaluru Mobility Challenge 2024.

> **Branch Scope (`harsha-database`):** Contains Phases 1–3 database architecture, PostgreSQL schema migration, Row Level Security (RLS), and reference seed data integrated into `develop` via PR #1. Backend REST APIs, Next.js frontend, Python ML pipeline, and Vercel deployment configs live on their respective contributor branches and integrated on `develop`.

## Integrated Live Production Deployment (from `develop`)
- **Frontend:** https://trafficpulse-web.vercel.app
- **Backend API:** https://trafficpulse-api.vercel.app
- **Database Health:** https://trafficpulse-api.vercel.app/api/v1/health/database

## Implemented Database Artifacts on This Branch
- **Database Design Blueprint:** [DATABASE_DESIGN.md](DATABASE_DESIGN.md)
- **Initial Schema Migration:** [20261217000100_initial_trafficpulse_schema.sql](supabase/migrations/20261217000100_initial_trafficpulse_schema.sql)
- **Reference Seed Data:** [seed.sql](supabase/seed.sql) (7 vehicle categories with PCU factors)
- **Supabase Configuration:** [supabase/config.jsonc](supabase/config.jsonc) (`bcvseouobwiuuocqgkng`) & [supabase/README.md](supabase/README.md)

### Seven Relational Tables
1. `junctions` — Monitored intersections, coordinates, lane counts, hourly PCU capacities
2. `vehicle_categories` — 7 vehicle classes (`car`, `two_wheeler`, `three_wheeler`, `bus`, `lcv`, `truck`, `bicycle`) and PCU weights
3. `simulation_scenarios` — Synthetic traffic scenario definitions (`uq_simulation_scenarios_single_default`)
4. `traffic_observations` — Timestamped 15-minute observation intervals (`TIMESTAMPTZ`, `is_simulated`, `data_source`)
5. `observation_vehicle_counts` — Per-category vehicle & PCU breakdown per observation
6. `turning_movements` — `left`, `straight`, `right` movement counts per observation
7. `traffic_forecasts` — Predicted aggregate and category-level volumes (`is_predicted`, `is_simulated_basis`, isolated from observations)

## Security & Data Provenance
- **Row Level Security:** Enabled (`ENABLE ROW LEVEL SECURITY`) on all 7 public tables with `default-deny` for `anon`/`authenticated` roles; database reads/writes execute strictly through the backend server using `SUPABASE_SERVICE_ROLE_KEY`.
- **Simulated Data Transparency:** Designed for synthetic traffic observations and predicted baselines—not live CCTV detection or official Bengaluru traffic authority feeds.
- **Note on Later RPC Migrations:** Atomic simulation, analytics aggregation, and forecast batch RPC migrations (`20261217000200`–`20261217000400`) were added later alongside backend implementation on `harsha-backend` and integrated on `develop`.

## Repository Documentation
- [CONTRIBUTING.md](CONTRIBUTING.md)
- [BRANCHING_STRATEGY.md](BRANCHING_STRATEGY.md)
- [ARCHITECTURE.md](ARCHITECTURE.md)
- [HACKATHON_WORKFLOW.md](HACKATHON_WORKFLOW.md)
- [TESTING.md](TESTING.md)

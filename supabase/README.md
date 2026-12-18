# TrafficPulse Supabase Database (`supabase/`)

This directory holds the Supabase CLI configuration, PostgreSQL migrations, and reference seed data for **TrafficPulse** (Supabase project ref: `bcvseouobwiuuocqgkng`).

## Files Included on This Branch (`harsha-database`)
- [config.jsonc](config.jsonc) — Linked Supabase CLI configuration (`bcvseouobwiuuocqgkng`)
- [migrations/20261217000100_initial_trafficpulse_schema.sql](migrations/20261217000100_initial_trafficpulse_schema.sql) — Creates all 7 relational tables (`junctions`, `vehicle_categories`, `simulation_scenarios`, `traffic_observations`, `observation_vehicle_counts`, `turning_movements`, `traffic_forecasts`), indexes, check/unique constraints, and enables Row Level Security (`ENABLE ROW LEVEL SECURITY`)
- [seed.sql](seed.sql) — Idempotently seeds the 7 supported vehicle categories (`car`, `two_wheeler`, `three_wheeler`, `bus`, `lcv`, `truck`, `bicycle`) and PCU conversion weights

## Security & Local CLI Usage
- **RLS Policy Posture:** Public `anon` and `authenticated` roles have zero direct table access (`default-deny`). Never expose `SUPABASE_SERVICE_ROLE_KEY` in frontend code or commit `.env` files.
- **CLI Verification (without resetting live data):**
  ```bash
  npx supabase login
  npx supabase link --project-ref bcvseouobwiuuocqgkng
  npx supabase migration list
  ```
- See [DATABASE_DESIGN.md](../DATABASE_DESIGN.md) for the complete entity-relationship design, normalization rationale, and analytics query patterns.

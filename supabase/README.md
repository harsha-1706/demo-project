# TrafficPulse Supabase Database (`supabase/`)

Supabase PostgreSQL configuration, SQL migrations, PostgreSQL RPC functions, and reference seed data for **TrafficPulse** (project reference: `bcvseouobwiuuocqgkng`).

## Migrations & Seed Inventory (4 Migrations)
1. [20261217000100_initial_trafficpulse_schema.sql](migrations/20261217000100_initial_trafficpulse_schema.sql) — Creates the 7 relational tables (`junctions`, `vehicle_categories`, `simulation_scenarios`, `traffic_observations`, `observation_vehicle_counts`, `turning_movements`, `traffic_forecasts`), indexes, constraints, and enables Row Level Security (`ENABLE ROW LEVEL SECURITY`).
2. [20261217000200_simulation_atomic_rpc.sql](migrations/20261217000200_simulation_atomic_rpc.sql) — Atomic transaction RPC `public.insert_simulated_observations_batch` inserting observations, category counts, and turning movements.
3. [20261217000300_analytics_aggregation_rpcs.sql](migrations/20261217000300_analytics_aggregation_rpcs.sql) — Read-only SQL aggregation RPCs (`get_analytics_overview`, `get_analytics_junction_detail`, `get_analytics_traffic_trends`, `get_analytics_vehicle_distribution`, `get_analytics_congestion`, `get_analytics_turning_movements`).
4. [20261217000400_forecast_atomic_rpc.sql](migrations/20261217000400_forecast_atomic_rpc.sql) — Atomic batch insert RPC `public.insert_forecasts_batch` used by both the statistical baseline and ML predictor.
5. [seed.sql](seed.sql) — Idempotently seeds the 7 supported vehicle categories (`car`, `two_wheeler`, `three_wheeler`, `bus`, `lcv`, `truck`, `bicycle`) and PCU weights.

## Security & Free-Tier Posture
- **RLS Default-Deny:** `anon` and `authenticated` roles have zero table or RPC execute permissions; all RPCs grant `EXECUTE` exclusively to `service_role` and run only inside the Express backend (`trafficpulse-api`).
- **Free Tier Note:** Supabase Free projects can pause after extended zero-activity periods.
- See [DATABASE_DESIGN.md](../DATABASE_DESIGN.md) for full entity schemas, constraints, indexes, and ER diagrams.

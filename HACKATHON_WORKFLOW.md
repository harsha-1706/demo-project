# Development Workflow

This document outlines the team's phased execution and collaboration workflow for the **TrafficPulse** demo project (`harsha-1706/demo-project`).

## Phase 1: Architecture Alignment & Environment Setup
1. Review [ARCHITECTURE.md](ARCHITECTURE.md), [BRANCHING_STRATEGY.md](BRANCHING_STRATEGY.md), and [TESTING.md](TESTING.md) as a team.
2. Finalize REST API contracts, Supabase PostgreSQL schema boundaries, and simulated dataset conventions before parallel implementation begins.
3. Update `.env.example` (variable keys only, never real secrets) as environment requirements become concrete.
4. Sync all contributor branches from `develop` once foundational setup PRs are merged.

## Phase 2: Parallel Feature Development
Each contributor works independently on their assigned branch:
- **Harsha (`harsha-database`)**: Supabase PostgreSQL schema, migrations, data layer integration, and simulated observation provenance fields.
- **Harsha (`harsha-backend`)**: Node.js / Express.js REST API endpoints, validation, and analytics aggregation logic.
- **Nihal (`nihal-frontend`)**: Web dashboard UI, visualizations, junction-level views, and REST API integration.
- **Future ML Stream (`vishwa-ml-llm-automation`)**: Python-based forecasting and automation extensions (retained from reference branching structure; active assignment to be decided later).

## Phase 3: Continuous Integration into `develop`
1. Open small, focused Pull Requests from contributor branches into `develop` early and often.
2. Resolve merge conflicts collaboratively via PRs into `develop`.
3. Verify frontend, backend, database, and future ML interfaces work together end-to-end on `develop`.
4. Expand CI checks in `.github/workflows/` as application code and automated tests are introduced.

## Phase 4: Integration Verification & Demo Readiness
1. Verify integrated builds from `develop` with prepared and simulated traffic observations.
2. Run Postman API checks, automated backend tests, and frontend/integration checks per [TESTING.md](TESTING.md).
3. Confirm all simulated data is clearly labeled as simulated across API payloads and UI components.
4. Fix any integration or environment issues via PRs into `develop`.

## Phase 5: Final Release to `main`
1. Confirm `develop` is stable, all checks pass, and the end-to-end demo flow is verified.
2. Open a Pull Request from `develop` to `main`.
3. Complete final review and merge into `main`.
4. Verify the demo-ready state on `main`.

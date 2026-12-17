# System Architecture

> **Status: Initial Overview (Repository Initialization Phase)**
> Application code, database schemas, and service endpoints are not implemented yet. They will be built incrementally on the designated contributor branches after initialization.

## Overview

**TrafficPulse** is an independent **Mobility Tech** demo project delivering a web-based traffic analytics application. It visualizes vehicle movement, traffic volume, junction-level patterns, historical trends, and short-term traffic forecasts.

- **Inspiration & Independence:** TrafficPulse is inspired by the Bengaluru Mobility Challenge 2024. It is an independent demo project and is not the original competition solution.
- **Data Strategy:** Rather than implementing CCTV video processing or a computer vision pipeline initially, TrafficPulse operates on structured, prepared, and simulated traffic observations. All simulated datasets, metrics, and forecast outputs must be explicitly identified as simulated.

## Selected Technology Stack

| Component | Technology | Role |
| --- | --- | --- |
| Backend Runtime & Framework | Node.js, Express.js (JavaScript) | REST API server, business logic, and data aggregation |
| Database | Supabase PostgreSQL | Persistent storage for junctions, traffic observations, and forecasts |
| Database Integration | Supabase JavaScript Client | Server-side query and persistence integration |
| API Style | REST | JSON endpoints for analytics, historical trends, and forecasts |
| Future ML / Forecasting | Python | Short-term traffic forecasting and automation extensions |
| Testing | Postman, Automated backend testing | API contract verification, unit/integration testing |
| Version Control | Git, GitHub | Six-branch governance and CI verification |

## Planned High-Level Component Boundaries

1. **Frontend Client (`nihal-frontend`)**
   - Web-based dashboard for vehicle movement, junction-level volume visualization, historical trend charts, and short-term forecast views.
   - Clearly labels all simulated observations and predictions in the UI.
2. **Backend REST API (`harsha-backend`)**
   - Node.js / Express.js service exposing REST endpoints for junction metrics, aggregated volume summaries, historical queries, and forecast retrieval.
   - Validates request parameters and enforces clean API contracts.
3. **Database & Data Layer (`harsha-database`)**
   - Supabase PostgreSQL schema, migrations, and data access integration using the Supabase JavaScript Client.
   - Stores structured, prepared, and simulated traffic observations with explicit simulation provenance metadata.
4. **Future ML & Forecasting (`vishwa-ml-llm-automation`)**
   - Reserved stream for Python-based short-term traffic forecasting and automation workflows (assignment and scope to be finalized in a later phase).

## Next Steps

Detailed API contracts, Supabase PostgreSQL schema definitions, and deployment topology will be added progressively as each development phase begins via Pull Requests into `develop`.

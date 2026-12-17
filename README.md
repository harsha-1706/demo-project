# TrafficPulse

**TrafficPulse** is an independent **Mobility Tech** demo project for web-based traffic analytics.

> **Status:** Repository Initialization Only — Governance, branching structure, and documentation are established here prior to incremental backend, database, and frontend development.

## Project Overview

TrafficPulse is designed to visualize vehicle movement, traffic volume, junction-level patterns, historical trends, and short-term traffic forecasts.

- **Inspiration & Independence:** Inspired by the Bengaluru Mobility Challenge 2024, this repository is an independent demo project and is not the original competition solution.
- **Data Approach:** Initial iterations use structured, prepared, and simulated traffic observations rather than CCTV video processing or a computer vision pipeline. All simulated data must be clearly identified as simulated across data models, API responses, and UI views.

## Planned Technology Stack

| Layer | Planned Technology |
| --- | --- |
| Backend | Node.js, Express.js (JavaScript) |
| Database | Supabase PostgreSQL |
| Database Integration | Supabase JavaScript Client |
| API | REST |
| Future ML | Python |
| Testing | Postman, Automated backend testing |
| Version Control | Git, GitHub |

## Team & Branch Ownership

| Member | Role | Responsibility | Assigned Branch |
| --- | --- | --- | --- |
| Harsha (`@harsha-1706`) | Repository Owner (`admin`) | Backend API, application logic, database schema, and data layer | `harsha-backend`, `harsha-database` |
| Nihal | Collaborator | Frontend development | `nihal-frontend` |
| TBD | To be assigned | ML, forecasting, and automation (branch retained from reference structure; active assignment to be decided later) | `vishwa-ml-llm-automation` |

## Repository Documentation

- [CONTRIBUTING.md](CONTRIBUTING.md) — Team roles, branch usage, PR expectations, and collaboration rules
- [BRANCHING_STRATEGY.md](BRANCHING_STRATEGY.md) — Branch structure, promotion workflow, and protection policies
- [ARCHITECTURE.md](ARCHITECTURE.md) — TrafficPulse system overview, data approach, and planned technology stack
- [HACKATHON_WORKFLOW.md](HACKATHON_WORKFLOW.md) — Phased execution and integration workflow for incremental development
- [TESTING.md](TESTING.md) — Testing policy, validation layers, and release approval requirements

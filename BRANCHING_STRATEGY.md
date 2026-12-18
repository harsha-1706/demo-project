# Branching Strategy

This repository uses a structured six-branch model designed for parallel development with controlled integration and a protected release branch.

## Branch Overview

| Branch | Owner | Purpose | Direct Pushes |
| --- | --- | --- | --- |
| `main` | Harsha (`@harsha-1706`) | Stable release and governance baseline (PR from `develop` only) | Blocked (PR from `develop` only) |
| `develop` | Team (managed via PRs) | Central integration, full-stack QA, and production deployment source (`Vercel` CLI deploys from `develop`) | Blocked (PR from contributor branches only) |
| `harsha-database` | Harsha (`@harsha-1706`) | Database design blueprint, PostgreSQL schema migration, seed data, and Supabase setup | Allowed for Harsha |
| `harsha-backend` | Harsha (`@harsha-1706`) | Express REST API, analytics/forecasting/simulation services, Vercel config, and documentation | Allowed for Harsha |
| `nihal-frontend` | Nihal (`@kandikatlanihal0-dotcom`) | Next.js web dashboard, Leaflet maps, charts, and REST integration | Allowed for Nihal |
| `vishwa-ml-llm-automation` | Vishwa (`@25211a05m8-wq`) | Python ML training pipeline, Node inference engine, grounded AI explanation service, and AI UI panel | Allowed for Vishwa |

All six branches originate from the same clean initial repository governance commit (`bf42b74`).

## Promotion Workflow

```text
harsha-database           ─┐ (PR #1 merged)
harsha-backend            ─┼─► Pull Request ─► develop (Integrated & Deployed) ─► Pull Request ─► main
nihal-frontend            ─┤ (PR #3, #4, #5 merged)
vishwa-ml-llm-automation  ─┘ (PR #7 merged)
```

1. **Develop on assigned branches:** Each contributor builds and verifies changes on their assigned branch.
2. **Integrate via `develop`:** Contributors submit Pull Requests into `develop` (PR #1 database, PR #2 backend, PR #3–#5 frontend, PR #6 Vercel deployment, PR #7 ML/AI).
3. **Verify on `develop`:** Integration testing, Edge CDP browser QA, and production Vercel deployments run from verified `develop` commits.
4. **Promote to `main`:** Only when ready for final release promotion is a Pull Request opened from `develop` to `main` (enforced by `.github/workflows/repo-governance.yml`).

## Branch Protection & Repository Rulesets

- **`main` protection policy:**
  - Require Pull Requests before merging (`required_approving_review_count: 1`, `dismiss_stale_reviews: true`, conversation resolution required).
  - Require `Validate documentation and branch policy` to pass and `main` to be up to date (`strict: true`).
  - Enforce for administrators (`enforce_admins: true`), block force pushes and branch deletion.
  - CI workflow rule rejects any PR targeting `main` whose `head_ref` is not `develop`.
- **`develop` protection policy:**
  - Require Pull Requests before merging (`required_approving_review_count: 1`, `dismiss_stale_reviews: true`, conversation resolution required).
  - Require `Validate documentation and branch policy` to pass.
  - Enforce for administrators (`enforce_admins: true`), block force pushes and branch deletion.
- **Contributor branch ruleset (`Protect Contributor Branches`):**
  - Blocks deletion and non-fast-forward (force) pushes across contributor branches.

# Contributing Guidelines

Welcome to the **TrafficPulse** repository (`harsha-1706/demo-project`). Follow these guidelines to keep collaboration structured, clean, and conflict-free across parallel development streams.

## Team Members and Responsibilities

| Member | GitHub Role | Responsibilities | Assigned Branch(es) |
| --- | --- | --- | --- |
| Harsha (`@harsha-1706`) | Repository Owner (`admin`) | Backend REST API, database schema, RPC migrations, Supabase connectivity, Vercel deployment, and integration governance | `harsha-backend`, `harsha-database` |
| Nihal (`@kandikatlanihal0-dotcom`) | Collaborator (`write`) | Next.js frontend UI, interactive Leaflet maps, visualizations, client state, and REST API integration | `nihal-frontend` |
| Vishwa (`@25211a05m8-wq`) | Collaborator (`write`) | Python offline ML pipeline, serialized inference engine, grounded AI explanation service, and AI predictor integration | `vishwa-ml-llm-automation` |

## Using Your Assigned Branch

1. Clone the repository and check out your assigned branch:
   ```bash
   git clone https://github.com/harsha-1706/demo-project.git
   cd demo-project
   git checkout <your-assigned-branch>
   ```
2. Always commit and push your work **only** to your assigned contributor branch.
3. Periodically fetch and merge the latest `develop` into your assigned branch to stay aligned with integrated changes:
   ```bash
   git fetch origin
   git merge origin/develop
   ```
4. Never push directly to `main` or `develop`, and never push to another contributor's branch without explicit coordination.

> **Important Note on GitHub Personal Repository Permissions:**
> Because this repository is hosted under a personal GitHub user account, GitHub does not support per-user push restrictions on individual contributor branches. Branch isolation relies on team governance, rulesets blocking branch deletion/force-push, and required Pull Request reviews on `develop` and `main`.

## Pull Request Expectations

- **Target branch:** All contributor work must be submitted via Pull Request into `develop`.
- **Independent review:** `develop` and `main` enforce `required_approving_review_count: 1`, `enforce_admins: true`, and `Validate documentation and branch policy` CI checks before merging.
- **No direct PRs to `main`:** Do not open Pull Requests from contributor branches directly into `main`. Only verified changes from `develop` may be promoted to `main`.
- **Before opening a PR:**
  - Ensure your branch is synchronized with `origin/develop`.
  - Verify automated tests pass (`npm --prefix backend test`, `node --test apps/web/tests/ai-predictor-helpers.test.mjs`, `python -m unittest discover -s ml -p "test_*.py" -v`, frontend `typecheck`, `lint`, and `build`).
  - Ensure all synthetic observations (`isSimulated`) and predictions (`isPredicted` / `isSimulationData`) remain clearly labeled as synthetic demo data.
  - Never expose `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, or `.env` files in commits or `NEXT_PUBLIC_*` variables.

## Commit Message Conventions

Use clear, imperative Conventional Commits:

```text
<type>(<scope>): <short summary>
```

Common types: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `ci`.

## Protecting Each Other's Work

- Do **not** force-push (`git push --force`) or delete any shared branch.
- Coordinate shared interface changes (OpenAPI REST contracts, Supabase schema/RPCs, Vercel config, `.env.example`) before modifying cross-team files.
- Resolve merge conflicts by merging `origin/develop` cleanly and having an independent teammate review the integration PR.

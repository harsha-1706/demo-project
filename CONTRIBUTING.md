# Contributing Guidelines

Welcome to the **TrafficPulse** repository (`harsha-1706/demo-project`). Follow these guidelines to keep collaboration structured, clean, and conflict-free across parallel development streams.

## Team Members and Responsibilities

| Member | GitHub Role | Responsibilities | Assigned Branch(es) |
| --- | --- | --- | --- |
| Harsha (`@harsha-1706`) | Repository Owner (`admin`) | Backend API, application logic, database schema, migrations, and data layer | `harsha-backend`, `harsha-database` |
| Nihal | Collaborator (`write`) | Frontend UI, visualizations, client state, and API integration | `nihal-frontend` |
| TBD | To be decided | ML, forecasting, and automation (retained from reference branching structure; active assignment to be decided later) | `vishwa-ml-llm-automation` |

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
4. Never push directly to `main` or `develop`, and never push to another contributor's branch.

> **Important Note on GitHub Personal Repository Permissions:**
> Because this repository is hosted under a personal GitHub user account, GitHub does not support per-user push restrictions on individual contributor branches. Repository-wide `write` collaborator permissions technically permit pushing to unprotected contributor branches. Branch isolation therefore relies on team discipline and strict adherence to this workflow alongside branch protection on `main` and `develop`.

## Pull Request Expectations

- **Target branch:** All contributor work must be submitted via Pull Request into `develop`.
- **No direct PRs to `main`:** Do not open Pull Requests from contributor branches directly into `main`. Only verified changes from `develop` may be promoted to `main`.
- **Before opening a PR:**
  - Ensure your branch is up to date with `develop`.
  - Verify all repository checks pass.
  - Keep changes scoped to your area of responsibility.
  - Ensure any simulated traffic data introduced or consumed is clearly labeled as simulated.
- **PR description:** Include a brief summary of what changed, any cross-team interface/contract updates, and how the change was verified.

## Commit Message Conventions

Use clear, concise, imperative commit messages. Recommended format (Conventional Commits):

```text
<type>(<scope>): <short summary>
```

Examples:
- `feat(frontend): add junction volume chart shell`
- `feat(backend): add health check endpoint`
- `fix(database): correct junction observation index`
- `docs(architecture): document REST endpoint contracts`
- `test(api): add Postman collection and integration checks`

Common types: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `ci`.

## Protecting Each Other's Work

- Do **not** modify, overwrite, or delete another contributor's files or branch commits without prior coordination.
- Do **not** force-push (`git push --force`) to any shared branch.
- Coordinate shared interface changes (REST API contracts, Supabase schema boundaries, environment variable names, shared configs) before editing files owned by another stream.
- Never commit `.env` files, API keys, tokens, or credentials.

## Reporting and Resolving Conflicts

If you encounter a merge conflict or overlapping file edit:

1. **Stop** — do not force-overwrite another contributor's changes.
2. **Communicate immediately** with the affected teammate(s) and open a GitHub issue or draft PR referencing the conflicting files.
3. **Resolve cleanly** by merging `origin/develop` into your branch, coordinating the resolution with the other author, and having the affected contributor review the integration PR into `develop`.

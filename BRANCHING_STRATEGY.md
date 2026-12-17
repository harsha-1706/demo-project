# Branching Strategy

This repository uses a structured six-branch model designed for parallel development with controlled integration and a protected release branch.

## Branch Overview

| Branch | Owner | Purpose | Direct Pushes |
| --- | --- | --- | --- |
| `main` | Harsha (`@harsha-1706`) | Stable, verified release branch and final demo-ready application (default branch) | Blocked (PR from `develop` only) |
| `develop` | Team (managed via PRs) | Central integration, testing, and demo readiness verification branch | Blocked (PR from contributor branches only) |
| `nihal-frontend` | Nihal | Frontend development | Allowed for Nihal |
| `harsha-backend` | Harsha (`@harsha-1706`) | Backend API and application logic development | Allowed for Harsha |
| `harsha-database` | Harsha (`@harsha-1706`) | Database schema, migrations, database integration, and data layer | Allowed for Harsha |
| `vishwa-ml-llm-automation` | TBD (retained from reference structure) | ML, forecasting, and automation development (active assignment to be decided later) | Reserved for assigned owner |

All six branches are initialized from the same clean initial repository commit.

## Promotion Workflow

```text
nihal-frontend            ─┐
harsha-backend            ─┼─► Pull Request ─► develop ─► Integration & Testing ─► Pull Request ─► main
harsha-database           ─┤
vishwa-ml-llm-automation  ─┘
```

1. **Develop on assigned branches:** Each contributor builds and tests changes on their assigned branch.
2. **Integrate via `develop`:** Contributors open Pull Requests from their assigned branch into `develop`.
3. **Verify on `develop`:** `develop` is used to combine team work, resolve conflicts, verify frontend/backend/database/ML integration, run automated and regression tests, and validate demo readiness.
4. **Promote to `main`:** Only after `develop` is verified and approved is a Pull Request opened from `develop` to `main`.

## Pull Request Rules

- Contributor branches **must** target `develop`, never `main`.
- Only `develop` may be merged into `main`.
- Direct pushes to `main` and `develop` are prohibited by workflow and branch protection.
- Force pushes and branch deletions are prohibited on protected branches (`main` and `develop`) and guarded by rulesets on contributor branches.

## Conflict Resolution Rules

1. Pull `origin/develop` into your contributor branch regularly to catch conflicts early.
2. Never resolve a conflict by blindly accepting your own changes over another contributor's work.
3. If two streams touch the same boundary (e.g., REST API contract, database schema, `.env.example`), both owners must review the resolution before merging into `develop`.
4. Never rewrite history or force-push on `develop` or `main`.

## Branch Protection & Personal Repository Permission Limitations

- **`main` protection policy:**
  - Require Pull Requests before merging (with approving review and conversation resolution).
  - Require status checks (`Validate documentation and branch policy`) to pass and require branch to be up to date before merging.
  - Enforce rules for administrators (`enforce_admins`), and block force pushes and branch deletion.
- **`develop` protection policy:**
  - Require Pull Requests before merging so contributor work enters `develop` through reviewable PRs.
  - Require status checks (`Validate documentation and branch policy`) to pass before merging.
  - Enforce rules for administrators (`enforce_admins`), and block force pushes and branch deletion.
- **Contributor branch ruleset:**
  - Block branch deletion and non-fast-forward (force) pushes on all four contributor branches.
- **Limitation on contributor branches (GitHub personal account):**
  - On a repository owned by a personal GitHub user account (rather than a GitHub Organization), GitHub does **not** support branch-specific user push restrictions (`restrictions` in classic branch protection is organization-only, and repository rulesets do not support per-individual-user bypass actors).
  - As a result, collaborators granted repository-wide `write` permission technically have Git push access to unprotected contributor branches.
  - Strict isolation between `nihal-frontend`, `harsha-backend`, `harsha-database`, and `vishwa-ml-llm-automation` is therefore enforced by team governance, PR review discipline, and repository CI checks rather than per-branch GitHub ACLs.

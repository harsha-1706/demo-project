# Testing Policy

This document defines the testing and verification policy for **TrafficPulse** (`harsha-1706/demo-project`). Concrete test suites and CI test commands will be added incrementally as backend, database, and frontend modules are implemented.

## Selected Testing Tooling

- **Postman:** Manual and collection-based REST API endpoint verification, payload validation, and regression checks.
- **Automated Backend Testing:** Unit and integration test suites for Node.js / Express.js services and Supabase data access boundaries.

## Testing Layers

### 1. Unit Testing
- Individual functions, analytics calculations, request validators, and UI components must have focused unit tests covering expected behavior and edge cases.
- Unit tests should run quickly without requiring external network calls or live production databases.

### 2. Integration Testing
- Verify interactions across component boundaries when integrating contributor branches into `develop`:
  - Backend ↔ Supabase PostgreSQL queries, client integration, and schema/migration alignment.
  - Frontend ↔ Backend REST API request/response contracts and error handling.
  - Backend ↔ Future Python ML/forecasting interfaces and payload validation.

### 3. API and Database Testing
- Validate REST request schemas, HTTP status codes, error responses, and simulated-data provenance fields using Postman collections and automated backend tests.
- Verify Supabase database schemas, constraints, and migrations are repeatable and do not break existing queries.

### 4. Frontend Testing
- Verify critical analytics user flows, junction filters, historical/forecast visualizations, loading/error states, and clear labeling of simulated data.
- Ensure production builds complete cleanly without unresolved lint or bundling errors.

### 5. Regression Testing
- Every bug fix or integration fix merged into `develop` should include a verification check ensuring previously working flows remain intact.
- Run the core end-to-end smoke path on `develop` before promoting to `main`.

### 6. Deployment & Hygiene Verification
- Verify `.env.example` completeness and ensure no `.env` files, credentials, or API keys are committed.
- Confirm the integrated `develop` build starts cleanly and passes health/smoke checks before promoting to `main`.

## Release Approval Requirements

Before merging `develop` into `main`:
1. All required GitHub Actions / status checks (`Validate documentation and branch policy`, plus future test workflows) must pass.
2. Integration, Postman API verification, and regression checks on `develop` must be complete with no known blocking defects.
3. The Pull Request from `develop` to `main` must be reviewed and approved by the repository owner / team leads.

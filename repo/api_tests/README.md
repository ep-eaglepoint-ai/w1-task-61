# API Tests

This directory documents the repo's API-facing verification entrypoints.

Current sources of API and workflow coverage:

- `e2e/scaffold.spec.ts` - end-to-end browser and API-backed operator flows
- `e2e/api-integration.spec.ts` - live-stack API integration checks for auth, inventory traceability, and runtime evaluation
- `backend/test/app.test.ts` - backend HTTP envelope and bootstrap/health checks

Canonical commands:

```sh
./run_tests.sh api
pnpm exec playwright test
```

Acceptance notes:

- `./run_tests.sh api` now resets the MySQL volume before startup.
- The Playwright suite runs serially for mutation-heavy flows to avoid cross-test state leakage.

# LeaseOps Test Strategy

## 1. Goals

- validate domain rules before UI polish
- ensure traceability-critical records remain reproducible
- protect against regression in billing, inventory, and reconciliation logic
- keep API contracts stable for the Vue frontend
- keep frontend and backend critical-path coverage at 90%+ and record the current audited status in `docs/test-coverage.md`

## 2. Test Layers

## 2.1 Unit Tests

Focus:

- cancellation fee calculation
- reschedule cutoff policy
- late-fee calculation
- idempotency and duplicate reference checks
- request-signature validation helpers
- profile-completeness scoring
- environment normalization helpers

## 2.2 Service Tests

Focus:

- inventory movement validation and balance updates
- concurrent inventory movement rejection when combined writes would overdraw stock
- order lifecycle transitions and blocked actions
- bill generation and penalty application
- payment posting and allocation
- privacy-log emission and permission enforcement
- service-level record-scope enforcement for limited roles
- schedule-level record-scope enforcement for limited billing readers

## 2.3 Repository And Query Tests

Focus:

- ledger replay correctness
- snapshot reconstruction
- bill aging queries
- reconciliation exception queries
- audit and privacy log filters

## 2.4 API Contract Tests

Focus:

- request validation
- response schema stability
- error envelope consistency
- auth/signature/nonce failure responses
- CSRF failure paths and successful signed-write validation
- MFA enrollment, reset, and recovery-state responses
- inventory scan, snapshot detail, point-in-time replay, order detail/list, flag transition, runtime evaluation, and admin session-inventory route contracts

## 2.4.1 Live API Integration Tests

Focus:

- non-admin self-session bootstrap against the real stack
- inventory snapshot detail and point-in-time replay against the real stack
- concurrent inventory move rejection against the real stack
- runtime feature-flag and experiment evaluation against the real stack
- administrator revoke-all session behavior against the real stack
- customer-service billing schedule isolation against the real stack

## 2.5 Frontend Tests

Focus:

- permission-based visibility
- route-level auth redirect and forbidden handling
- feature-level read-only vs manage-only mutation boundaries
- limited-role workspace bootstrap without unrelated endpoint failures
- workflow guard messaging
- masked vs unmasked field rendering
- MFA enrollment and rotation surfaces
- inventory shortfall conflict display
- local statement-file import parsing and submit behavior
- billing reconciliation exception handling UI
- client-side validation for critical mutation forms before server submission
- logout/login session isolation and stale-state cleanup

## 2.6 End-To-End Tests

Critical flows:

- sign in and MFA
- scaffold dashboard bootstrap and runtime readiness
- logout -> login as another user without stale workspace data leakage
- inventory move success
- inventory shortfall rejection
- concurrent inventory overdraw rejection
- administrator cross-user session inventory and revocation
- order create -> pay -> ticket -> fulfill
- reschedule allowed and blocked cases
- paid-order cancellation from the browser flow
- refund from the order detail workflow
- cancellation within free window and fee-applied window
- monthly bill generation and payment posting
- duplicate payment reference feedback
- duplicate WeChat reference handling
- limited-role billing schedule isolation
- protected-data reveal with privacy log creation

Execution rules:

- mutation-heavy Playwright flows run serially against one reset database per acceptance run
- acceptance runs drop the MySQL volume before startup so prior state cannot leak between runs
- critical API waits capture real response status and body instead of timing out behind `response.ok()` filters

## 3. Test Data Strategy

- seed deterministic warehouses, bins, items, customers, and billing schedules
- keep reusable fixture sets for inventory, order, and payment scenarios
- include protected-field fixtures to verify masking and privacy logs

## 4. Environments

- local developer test environment with Docker Compose
- CI environment using disposable MySQL database
- end-to-end environment with seeded data and import samples
- Playwright is the required end-to-end framework for browser-based flow verification.

## 5. Release Gates

Before implementation phase completion for each module:

- unit tests pass
- service tests pass
- API contract tests pass
- required end-to-end happy path passes
- required failure-path tests pass

## 6. Highest-Risk Regression Areas

- stock movement causing silent negative balances
- concurrent stock movement causing lost updates or double-success responses
- duplicate payment processing
- incorrect fee windows due to timezone handling
- missing privacy access logs for protected reads
- bill and fund ledger drift after reversals or refunds
- scoped reads returning records outside the acting role's documented business boundary
- billing schedule reads returning unrelated customer/order records to limited roles
- monitoring rollups losing the actor/session/correlation context needed for investigations

## 7. Canonical Commands

- `./run_tests.sh unit`
- `./run_tests.sh api`
- `./run_tests.sh all`
- `pnpm typecheck`
- `pnpm test`
- `pnpm build`
- `pnpm exec playwright test`

## 8. Coverage Accounting

- `docs/test-coverage.md` is the canonical FE/BE critical-path coverage audit.
- The percentages in that document are **critical-path percentages**, not statement/branch percentages.
- Instrumented line coverage is still a follow-up improvement and is not yet emitted by the current package scripts.

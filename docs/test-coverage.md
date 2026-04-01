# LeaseOps Test Coverage

## 1. Coverage Model

This repo currently tracks **critical-path coverage**, not instrumented statement/branch coverage.

- Backend and frontend package scripts do **not** currently emit Istanbul/V8 line-coverage reports.
- The release gate is instead based on whether the system's critical operator and safety paths are directly covered by automated tests.
- The target remains **90%+ of critical paths** for both frontend and backend.

Current instrumented code-coverage status:

- Backend line/branch coverage: not configured in repo scripts yet
- Frontend line/branch coverage: not configured in repo scripts yet

## 2. Current Summary

| Layer | Covered Critical Paths | Catalogued Critical Paths | Coverage % |
| --- | ---: | ---: | ---: |
| Backend | 33 | 33 | 100.0% |
| Frontend | 32 | 32 | 100.0% |
| Cross-stack acceptance flows | 20 | 20 | 100.0% |

Current FE/BE critical-path coverage range: **100.0%-100.0%** across the catalogued release-critical paths.

## 3. Backend Coverage

| Backend Domain | Covered / Total | Coverage % | Primary Evidence |
| --- | ---: | ---: | --- |
| Auth, security, admin, MFA, sessions, OAuth-compatible flows | 8 / 8 | 100.0% | `backend/test/auth-service.test.ts`, `backend/test/auth-security.test.ts`, `backend/test/admin-auth-routes.test.ts`, `e2e/api-integration.spec.ts` |
| Inventory movement, scan resolution, scoped reads, snapshot detail, point-in-time replay, concurrent write integrity | 6 / 6 | 100.0% | `backend/test/inventory-service.test.ts`, `backend/test/inventory-routes.test.ts`, `e2e/api-integration.spec.ts`, `e2e/scaffold.spec.ts` |
| Orders, fulfillment, reschedule, cancellation, refunds, privacy logging | 6 / 6 | 100.0% | `backend/test/orders-service.test.ts`, `backend/test/orders-routes.test.ts`, `e2e/scaffold.spec.ts` |
| Billing, invoicing, payments, duplicate references, reconciliation, scoped billing reads and schedules | 8 / 8 | 100.0% | `backend/test/billing-service.test.ts`, `backend/test/payments-service.test.ts`, `e2e/api-integration.spec.ts`, `e2e/scaffold.spec.ts` |
| Operations targeting, governance, flags, experiment assignment, monitoring, cleansing | 4 / 4 | 100.0% | `backend/test/operations.service.test.ts`, `backend/test/operations-governance.test.ts`, `backend/test/governance-routes.test.ts`, `e2e/api-integration.spec.ts`, `e2e/scaffold.spec.ts` |
| Platform/runtime verification: app envelope, jobs, logging, migrations, DB transaction behavior | 1 / 1 | 100.0% | `backend/test/app.test.ts`, `backend/test/jobs-service.test.ts`, `backend/test/logger.test.ts`, `backend/test/migration-runner.test.ts`, `backend/test/db-client.test.ts` |

Backend catalog used for the 33-path total:

1. health and bootstrap envelopes
2. security headers
3. password policy enforcement
4. JWT/session validation
5. lockout and idle-timeout handling
6. MFA enrollment/reset paths
7. self-session listing and admin session inventory
8. OAuth-compatible token/introspection flows
9. signed-request, nonce, and CSRF enforcement
10. inventory move success
11. inventory insufficient-stock rejection
12. inventory concurrent overdraw rejection
13. inventory scan resolution
14. inventory scoped balances/ledger reads
15. inventory snapshot detail
16. inventory point-in-time replay
17. order creation with pricing snapshot
18. order payment/ticket/fulfillment progression
19. cancellation free-window enforcement
20. cancellation fee-window enforcement
21. reschedule cutoff enforcement
22. refund bounds and duplicate refund behavior
23. protected-data reveal privacy logging
24. direct bill creation
25. billing schedule and generation runs
26. scoped billing schedule reads
27. invoice issue and waiver handling
28. scoped bill/invoice/receipt reads
29. offline payment posting
30. duplicate payment reference idempotency
31. statement import and reconciliation exceptions
32. operations targeting and runtime rollout evaluation
33. worker/job, migration, logging, and DB transaction safety paths

## 4. Frontend Coverage

| Frontend Domain | Covered / Total | Coverage % | Primary Evidence |
| --- | ---: | ---: | --- |
| Auth/admin surfaces: sign-in, MFA panel, managed-session inventory, session-isolation reset, managed-user password validation | 5 / 5 | 100.0% | `frontend/src/components/admin/SecurityMfaPanel.test.ts`, `frontend/src/components/admin/ManagedSessionInventoryPanel.test.ts`, `frontend/src/components/admin/CreateUserForm.test.ts`, `frontend/src/components/app/AppShell.session.test.ts`, `e2e/scaffold.spec.ts` |
| Inventory surfaces: move validation, scan resolver, traceability/history, happy-path move flow | 4 / 4 | 100.0% | `frontend/src/components/inventory/InventoryMoveForm.test.ts`, `frontend/src/components/inventory/InventoryScanPanel.test.ts`, `frontend/src/components/inventory/InventoryHistoryPanel.test.ts`, `e2e/scaffold.spec.ts` |
| Orders/customer-service surfaces: detail actions, create-form validation, fulfill flow, reschedule blocked/success paths, cancel/refund browser flows, protected-data reveal | 8 / 8 | 100.0% | `frontend/src/components/orders/OrderDetailPanel.test.ts`, `frontend/src/components/orders/OrderCreateForm.test.ts`, `e2e/scaffold.spec.ts` |
| Billing/payment surfaces: bill listing, direct-bill creation, payment-form validation, local statement-file import, payment/reconciliation flow, duplicate-reference feedback, billing.generate action boundary | 7 / 7 | 100.0% | `frontend/src/components/billing/BillsPanel.test.ts`, `frontend/src/components/billing/DirectBillForm.test.ts`, `frontend/src/components/billing/PaymentPostingPanel.test.ts`, `frontend/src/components/billing/ReconciliationPanel.test.ts`, `frontend/src/components/billing/BillingRunsPanel.test.ts`, `frontend/src/stores/billing.permissions.test.ts`, `e2e/scaffold.spec.ts` |
| Operations/governance surfaces: communications, training read-only boundary, monitoring, runtime evaluation, experiment/flag read-only boundaries, monitoring generation boundary, cleansing | 5 / 5 | 100.0% | `frontend/src/components/operations/CommunicationsPanel.test.ts`, `frontend/src/components/operations/TrainingPanel.test.ts`, `frontend/src/components/governance/AuditMonitoringPanel.test.ts`, `frontend/src/components/governance/RuntimeEvaluationPanel.test.ts`, `frontend/src/components/governance/ExperimentsPanel.test.ts`, `frontend/src/components/governance/FlagsPanel.test.ts`, `frontend/src/components/governance/DataCleansingPanel.test.ts`, `frontend/src/stores/governance.permissions.test.ts`, `e2e/scaffold.spec.ts`, `e2e/api-integration.spec.ts` |
| Dashboard/workspace visibility and route-guard surfaces, including limited-role bootstrap isolation | 4 / 4 | 100.0% | `frontend/src/components/dashboard/WorkspaceGrid.test.ts`, `frontend/src/components/dashboard/SystemStatusPanel.test.ts`, `frontend/src/router/router.integration.test.ts`, `e2e/scaffold.spec.ts` |

Frontend catalog used for the 32-path total:

1. administrator sign-in flow
2. managed-session inventory rendering
3. MFA/security panel rendering
4. managed-user password policy validation
5. inventory move shortfall messaging
6. inventory scan ambiguity/match handling
7. inventory history and traceability rendering
8. inventory happy-path movement flow
9. order detail action rendering
10. order create date-order validation
11. order create/pay/ticket/fulfill flow
12. reschedule cutoff error flow
13. reschedule success flow
14. bills list/filter surface
15. direct-bill creation form behavior
16. payment posting required reference validation
17. WeChat transaction-id validation
18. local statement-file import parsing and structured submit behavior
19. billing issue/payment/reconciliation flow
20. duplicate payment-reference feedback
21. billing.generate permission boundary for run controls and store mutation guards
22. operations communications content surfaces
23. training read-only vs training.manage boundary
24. governance monitoring/runtime evaluation and experiment visibility
25. flags/experiments manage-vs-read-only boundary
26. monitoring rollup generation permission boundary in UI and store action
27. route-level unauthenticated redirect and forbidden-route behavior, including non-admin admin-route denial
28. logout/login session isolation with stale-state cleanup
29. operations workspace bootstrap for publish-only users without unrelated training fetch failures
30. governance workspace bootstrap for monitoring-only users without unrelated audit fetch failures
31. paid-order cancellation from the browser flow
32. refund and protected-data reveal from the order detail workflow, including privacy-log visibility in governance

## 5. Cross-Stack Acceptance Coverage

The current live-stack acceptance catalog is covered by:

- `e2e/scaffold.spec.ts`
- `e2e/api-integration.spec.ts`

Catalogued acceptance flows: 20 / 20 covered.

1. admin sign-in and workspace access
2. frontend proxy health reachability
3. managed-user creation
4. operations publish flow
5. governance monitoring and cleansing flow
6. inventory movement success
7. inventory shortfall rejection
8. order create/pay/ticket/fulfill
9. reschedule cutoff rejection
10. reschedule success
11. billing issue/payment/reconciliation
12. duplicate payment-reference UI feedback
13. live self-session/admin revoke-all API behavior
14. live inventory traceability/runtime evaluation/duplicate-reference API behavior
15. live concurrent inventory overdraw rejection
16. live limited-role billing schedule isolation
17. live logout/login isolation across route-guarded workspaces
18. live paid-order cancellation from the order workspace
19. live refund from the order workspace
20. live protected-data reveal plus privacy-log visibility in governance

## 6. Quality Bar

- Do not let frontend critical-path coverage fall below **90%**.
- Do not let backend critical-path coverage fall below **90%**.
- Any new critical workflow must add at least one direct automated assertion at the most appropriate layer.
- Prefer both a focused domain test and an end-to-end proof for high-risk paths.

## 7. Next Improvement

The next quality step is to add true instrumented coverage reporting to both packages so this document can report:

- statement coverage
- branch coverage
- function coverage
- line coverage

Until then, this document is the canonical source for release-critical FE/BE coverage accounting.

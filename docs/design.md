# LeaseOps Suite Design

## 1. Overview

LeaseOps is an offline-capable inventory, order, billing, and compliance platform for rental businesses that operate multiple warehouses. The system runs on a local network, uses a Vue.js frontend with a Koa REST backend, persists to MySQL, and treats traceability as a core product requirement rather than a reporting add-on.

The design goal is to preserve a reliable chain of evidence from stock movement to order operations to bill generation to fund collection, while still giving each role a focused workspace that matches daily operational needs.

This document is a living design artifact and must be updated as implementation evolves. Related planning artifacts live in `docs/api-spec.md`, `docs/data-model.md`, `docs/state-machines.md`, `docs/permission-matrix.md`, `docs/logging-and-audit.md`, `docs/test-strategy.md`, `docs/test-coverage.md`, and `docs/docker-assumptions.md`.

## 2. Goals And Non-Goals

### 2.1 Goals

- Support multi-warehouse inventory with warehouse -> zone -> bin traceability.
- Enforce business rules on the server with immutable timelines and append-only ledgers where correctness matters.
- Separate operational order state from financial settlement state.
- Run fully offline on a local network with no cloud dependency and no outbound payment calls.
- Provide auditable security, privacy, and configuration history.

### 2.2 Non-Goals

- No public internet payment gateway orchestration.
- No consumer-facing self-service portal in the first release.
- No general-purpose LMS or campaign platform beyond lightweight internal tooling.
- No stock override flow in standard warehouse operations when balances would go negative.

## 3. Product Principles

- **Traceability first**: every critical business action produces durable records.
- **Server authority**: the backend owns validation, state transitions, and calculations.
- **Offline first**: runtime behavior cannot depend on external SaaS.
- **Explainable finance**: bills, penalties, and reconciliation must be reproducible from stored records.
- **Least privilege**: role access, data masking, and privacy logs are default behavior.

## 4. User Roles And Workspaces

| Role | Primary Responsibilities | Main Workspace Areas |
| --- | --- | --- |
| Administrator | Users, roles, sessions, flags, security controls | Admin console, access control, feature flags, device revocation |
| Operations Manager | Announcements, campaigns, personas, staff enablement | Operations hub, content targeting, training tools |
| Warehouse Clerk | Receiving, movement, issue, return, discrepancy review | Inventory move console, scan flow, location balances |
| Billing Specialist | Bills, receipts, invoices, reconciliation, penalties | Billing queue, payment posting, reconciliation workbench |
| Customer Service Agent | Orders, schedule changes, cancellations, refunds | Customer/order workspace, policy-guided actions |
| Auditor | Historical traceability, privacy review, monitoring, discrepancies | Audit explorer, point-in-time views, access logs |

Role-based access is enforced at both navigation and API layers. Sensitive fields remain masked unless the role has explicit permission to view them, and each protected read emits a privacy access log.

## 5. High-Level Architecture

## 5.1 Deployment Topology

- Browser-based Vue application served inside the local network.
- Koa API service hosting business APIs, auth endpoints, internal jobs, and import handlers.
- MySQL database as the source of truth for operational, financial, and audit data.
- Local file-import directory or operator-driven upload flow for WeChat statements and environmental feeds.
- Current scaffold packages the codebase as a pnpm workspace with `frontend`, `backend`, and `shared` packages.
- Current scaffold Docker runtime uses `frontend`, `backend`, `worker`, and `mysql` services, with `frontend` reverse-proxying `/api` traffic to the backend.
- Development configuration is supplied through inline variables and Docker configuration only; `.env` files are intentionally not used.

## 5.2 Frontend Architecture

- Vue 3 + TypeScript + Vite.
- Tailwind CSS with shadcn-style UI primitives for the component foundation.
- Vue Router for authenticated, role-aware workspace navigation.
- Pinia stores by domain: auth, inventory, orders, billing, operations, audit, flags.
- Shared shell with workspace switcher, notifications, recent activity, and session-expiry handling.
- Desktop-first layouts, dense data tables, side-panel detail views, and operator-friendly form flows.
- Immediate UI quantity refresh after successful server confirmation for inventory moves.
- The current scaffold implements a thin `AppShell`, a dashboard route, a system bootstrap composable, focused dashboard components for workspace overview and system readiness, and shadcn-style `Button`, `Badge`, and `Card` primitives.
- The dashboard bootstrap metadata now distinguishes implemented modules from modules that remain planned, and separately marks modules whose acceptance verification is still pending.
- Phase 2 adds an in-memory auth store, cookie-backed refresh flow, admin login/MFA surfaces, self-session control, managed-user creation UI, and a cross-user administrator session inventory for device revocation.
- Phase 4 adds an orders store plus a dedicated customer service workspace with protected customer intake, order queue/detail panels, pricing snapshots, and fulfillment controls.
- Phase 5 adds a billing store plus a billing engine workspace for schedules, generation runs, bill review, invoice issuance, and waiver receipts.
- Phase 6 extends the billing workspace with offline payment posting, structured WeChat statement imports, reconciliation runs, fund ledger visibility, and payment receipts.
- The billing workspace now also supports direct initial and supplemental bill creation for order-linked and ad hoc follow-up charges.
- The inventory workspace now includes a scan resolver that parses barcode and SKU input, reports ambiguous scans, and pre-fills the movement form when the operator confirms a match.
- Phase 7 adds an operations workspace for announcements, campaigns, audience tags, personas, audience assignments, training content, and profile-completeness prompts.
- Phase 8 adds a governance workspace for audit logs, feature flags, experiment definitions, monitoring rollups, linked request-context samples, data-cleansing mapping profiles, and release-readiness visibility.
- Queue-style views now surface local filter and pagination controls while backend collection endpoints also support opt-in paged responses for higher-volume use cases.
- The repo now includes a root `README.md`, a unified `run_tests.sh` workflow entrypoint, and explicit `api_tests/` and `unit_tests/` guide directories so local verification is discoverable without guessing package-specific commands.

## 5.3 Backend Architecture

- Koa monolith split into domain modules.
- Layers: router -> request middleware -> controller -> application service -> domain policy/state machine -> repository.
- Shared middleware for JWT/session auth, request signing, nonce replay defense, CSRF, input validation, correlation IDs, and audit emission.
- Background job runner in-process or as a sibling service using the same codebase and database.
- The current scaffold implements correlation IDs, security headers, structured success/error envelopes, `/api/v1/health`, and `/api/v1/system/bootstrap` as foundation endpoints.
- Phase 1 persistence baseline now includes MySQL connectivity, SQL migration and seed runners, and Docker startup migration execution.
- Phase 4 adds customer and order REST routes, pricing snapshot persistence, fulfillment-ticket allocation, and inventory-linked order issue actions.
- Phase 5 adds billing schedule, bill, line, run, invoice, and receipt records with deterministic monthly and penalty generation services.
- Phase 6 adds payment postings, payment references, allocations, fund ledger entries, statement imports, and reconciliation run records with explicit duplicate and exception handling.
- Collection routes for orders, bills, payments, and operations/governance list surfaces now accept filtering, sorting, and optional paged response parameters without breaking legacy unpaged callers.
- Limited-scope roles now enforce record visibility inside services, not just at the route-permission layer, so list/detail reads honor documented business scope boundaries across orders, billing, receipts, and inventory traceability surfaces.
- Phase 7 adds announcement, campaign, audience-tag, persona, question-bank, test-paper, and profile-rule records with publish, audience-assignment, and training flows.
- Phase 8 adds feature flags, experiments with explicit variants, persisted experiment assignments, feature-flag history, request metrics, monitoring rollups, environment mapping profiles, cleansing runs, and normalized records with quality metadata.
- Phase 9 adds release-readiness reporting plus backup and restore assets.

## 5.4 Shared Design Rules

- All money values use integer minor units.
- All business timestamps persist in UTC; all policy windows interpret local site time explicitly.
- All traceability-critical records are append-only.
- Derived balances and statuses may be materialized, but must always be reconstructible from primary records.
- Every API returns a consistent success or error contract.
- Temporary screenshots and traces stay in ignored local-output paths such as `tmp/`, while retained delivery evidence is summarized in markdown artifacts.

## 6. Bounded Contexts

## 6.1 Identity And Security

- Local JWT/session auth service for trusted-network operators with bearer access tokens, cookie-backed refresh, CSRF protection, signed state-changing requests, and a minimal OAuth-compatible token/introspection surface for local integrations.
- Password policy: minimum 12 characters with complexity enforcement.
- TOTP MFA with first-login enrollment for required users, authenticated self-service enrollment/rotation, and administrator reset for recovery.
- Failed login lockout for 15 minutes after 5 failed attempts.
- Idle session timeout after 30 minutes.
- Admin device-session revocation, including cross-user session inventory for practical device discovery.
- Signed requests with nonce and a 5-minute replay window.
- CSRF protection for browser session flows.
- XSS-safe output encoding and masked sensitive fields.
- Access tokens are kept in client memory only; refresh tokens are cookie-backed to reduce client-side storage exposure.
- State-changing authenticated browser requests use CSRF headers plus request signatures based on the active access token, timestamp, nonce, and request body.
- Phase 2 currently implements administrator login, MFA challenge verification, first-login enrollment, authenticated MFA rotation, administrator MFA reset, refresh, logout, current-user lookup, self-session listing for all authenticated users, OAuth-compatible token/introspection issuance, cross-user administrator session inventory, session revocation, and managed-user creation.

Core records:

- `users`
- `roles`
- `permissions`
- `user_role_assignments`
- `user_sessions`
- `login_attempts`
- `mfa_secrets`
- `privacy_access_logs`

## 6.2 Inventory And Warehouse Operations

- Warehouse hierarchy: warehouse -> zone -> bin.
- Item master supports standard SKUs, batch-tracked items, and serial-tracked items.
- Inventory statuses: `in_stock`, `issued`, `in_transit`, `scrapped`.
- Every stock change is an inventory ledger entry with source, destination, quantity, reason code, actor, and correlation reference.
- Non-negative validation applies to the source balance projection before commit.
- Daily inventory snapshots at 2:00 AM local time support historical reconstruction and discrepancy review through snapshot-detail lookup plus point-in-time balance replay.
- Phase 3 currently implements warehouse tree reads, item reads, balance projections, conflict-safe movement writes, recent ledger history, and manual snapshot execution.
- Scan resolution normalizes GS1-prefixed barcode payloads, raw barcode payloads, and `SKU:`-prefixed scanner input before matching registered inventory items.
- State-changing inventory writes require authenticated bearer access, CSRF validation, and signed requests with nonce replay protection.

Core records:

- `warehouses`
- `zones`
- `bins`
- `items`
- `item_batches`
- `item_serials`
- `reason_codes`
- `inventory_ledger_entries`
- `inventory_balance_projections`
- `inventory_snapshots`

## 6.3 Orders And Customer Service

- Guided lifecycle: create, pay, ticket/fulfill, cancel, reschedule, refund.
- Order pricing shows line items, taxes when applicable, and policy reminders.
- Immutable order timeline records every user and system action.
- Reschedules are blocked within 24 hours of the scheduled start time.
- Cancellations are free within 15 minutes of order creation; otherwise 10% fee capped at $50.00.
- Operational order state stays distinct from financial bill/payment state.
- Customer contact fields are encrypted before persistence and returned as masked values in standard workspace reads.
- Unmasked customer contact fields require an explicit reveal action with a business reason and emit a privacy access log.
- Current implementation prices order lines from item `daily_rate_minor`, stores immutable pricing snapshots, creates ready fulfillment tickets from live `in_stock` balances, and fulfills by issuing inventory through the existing movement ledger.
- Record-scope enforcement now limits warehouse and operations reads to operationally relevant orders, while customer service refund authority is constrained to orders created by the acting agent when the role is in a limited refund posture.

Core records:

- `customers`
- `orders`
- `order_lines`
- `order_pricing_snapshots`
- `order_timeline`
- `order_reschedules`
- `order_cancellations`
- `refund_requests`
- `fulfillment_tickets`
- `inventory_allocations`

## 6.4 Billing And Funds

- Bill types: `initial`, `recurring_monthly`, `supplemental`, `penalty`.
- Monthly recurring bills generate at 12:05 AM local time on the first day of each month.
- Due date is 7 calendar days after generation.
- Late fee rule: 1.5% per month after a 5-day grace period, minimum $5.00.
- Invoices are generated when bills are issued.
- Receipts now cover both waiver receipts and payment receipts.
- Offline postings support cash, check, and card.
- WeChat Pay is handled through structured statement imports and matched notification payload ingestion.
- Operators can create initial and supplemental bills directly when schedule-based recurring generation is not the correct workflow.
- Limited billing reads now enforce service-level scope: operations managers see bills linked to operational orders in their read scope, while customer service agents see bills, invoices, and receipts only for customers or orders they created.

Core records:

- `billing_schedules`
- `bills`
- `bill_lines`
- `bill_generation_runs`
- `invoices`
- `receipts`
- `payment_postings`
- `payment_references`
- `payment_allocations`
- `fund_ledger_entries`
- `wechat_statement_imports`
- `wechat_statement_rows`
- `reconciliation_runs`
- `reconciliation_run_items`

## 6.5 Operations Enablement

- Announcements with visibility rules by role, tag, persona, and publication window.
- Campaigns for internal operational messaging with the same backend-backed targeting dimensions.
- User tags and personas for segmentation, authored from the operations workspace, assignable to users, and referenced directly by announcement and campaign records.
- Non-manager reads enforce target-role, target-tag, target-persona, and publication-window checks before content is returned.
- Question bank and test papers for lightweight staff training.
- Profile completeness scoring with prompts until required fields reach 90%.

Core records:

- `announcements`
- `campaigns`
- `user_tags`
- `user_tag_assignments`
- `personas`
- `user_persona_assignments`
- `question_bank`
- `test_papers`
- `test_paper_items`
- `staff_assessments`
- `profile_completeness_rules`

## 6.6 Audit, Monitoring, And Flags

- Audit logs capture business, security, configuration, and job activity.
- Feature flags support group-based and percentage rollouts.
- A/B experiments use explicit variant definitions with stored allocation percentages and optional linkage to a backing feature flag.
- Local monitoring computes p95 API latency and error rate from locally collected telemetry.
- Request metrics now persist `correlation_id`, `actor_id`, and `session_id`, and monitoring rollups retain request-context samples so audit investigations can pivot directly from a rollup back to accountable request activity.

Core records:

- `audit_logs`
- `privacy_access_logs`
- `job_run_logs`
- `feature_flags`
- `feature_flag_rules`
- `feature_flag_history`
- `experiments`
- `experiment_assignments`
- `monitoring_rollups`

## 6.7 Data Cleansing And Warehouse Environment Model

- Internal pipeline ingests raw files or operator uploads.
- Standardization steps: mapping-profile field resolution, unit conversion, timezone alignment, outlier handling, and explicit missing-value strategies.
- Unified environment model stores temperature, humidity, wind speed, and precipitation with quality tags, quality details, source timestamps, and canonical UTC timestamps.

Core records:

- `environment_raw_imports`
- `environment_mapping_profiles`
- `environment_normalized_records`
- `quality_tags`
- `data_cleansing_runs`

## 7. Core State Models

## 7.1 Inventory Movement State Model

Inventory moves are modeled as validated ledger writes, not mutable stock edits.

Rules:

- Source quantity must be sufficient for the item, batch/serial, location, and status.
- Serial items always move as quantity `1`.
- `scrapped` is terminal in standard workflows.
- Order-linked issue and return actions must carry a business reference.
- Every successful move updates the latest balance projection and emits an audit event.

## 7.2 Order Lifecycle Model

Suggested operational states:

- `draft`
- `awaiting_payment`
- `paid`
- `ticketed`
- `fulfilled`
- `cancelled`
- `refunded`

Transition guards:

- `reschedule` blocked if `scheduled_start_at - now < 24h` in local business time.
- `cancel` fee rule depends on `now - created_at`.
- `fulfill` requires inventory allocation or issue success.
- `refund` requires a prior marked-paid order context and respects any previously applied cancellation fee.

## 7.3 Billing Lifecycle Model

Suggested bill states:

- `scheduled`
- `generated`
- `issued`
- `partially_paid`
- `paid`
- `overdue`
- `penalized`
- `closed`
- `waived`

Rules:

- Recurring generation is deterministic from billing schedule terms.
- Penalty generation references the original overdue balance and prior penalties.
- Payment application is transactional across payment posting, bill balance, receipt/invoice references, and fund ledger entries.
- The current implementation now covers generation, overdue/penalty evaluation, invoice issuance, waiver receipts, payment postings, structured statement imports, and reconciliation runs.

## 8. Data Design

## 8.1 Immutable Records

The following are append-only or timeline-based by design:

- inventory ledger entries
- inventory snapshot lines
- order timeline events
- bill generation run records
- penalty run records
- fund ledger entries
- audit logs
- privacy access logs
- feature flag history

## 8.2 Derived Read Models

To keep the UI responsive without losing traceability, the system should maintain derived read models that can be rebuilt from source records:

- inventory balances by location/status/item
- order summary views
- bill aging views
- payment reconciliation views
- feature flag evaluation summaries
- monitoring dashboards

## 8.3 Sensitive Data Handling

- Protected identifiers are encrypted at rest.
- Masking policy is enforced in serializers, not only in the frontend.
- Protected data reads log actor, field group, resource, and timestamp.

## 9. Background Jobs

| Job | Schedule | Purpose |
| --- | --- | --- |
| Inventory Snapshot | Daily at 2:00 AM local | Freeze point-in-time balances for audit and discrepancy investigation |
| Monthly Bill Generation | 12:05 AM local on day 1 | Generate recurring monthly bills with due date +7 days |
| Penalty Evaluation | Daily, configurable | Apply late fees after grace period using reproducible rules |
| Monitoring Rollup | Every 5 minutes, configurable | Compute local p95 latency and error rate aggregates |
| Data Cleansing Run | On import or scheduled batch | Normalize environmental data into unified warehouse-environment records |

All jobs write run records, status, affected record counts, errors, and audit events.

The current implementation includes manual override execution through the API plus worker-driven scheduled inventory snapshots, monthly billing generation, and penalty evaluation with one tracked run per schedule window.

## 10. Security Design

## 10.1 Authentication And Sessions

- Users authenticate through the local auth service.
- JWT access tokens represent the authenticated principal.
- Refresh/session records are stored server-side for revocation and idle timeout tracking.
- TOTP is enforced per user policy.

## 10.2 Request Protection

- Every API request includes a nonce, timestamp, and request signature.
- The server rejects replays older than 5 minutes or previously seen nonces.
- Browser-originating session requests require CSRF protection.

## 10.3 Authorization

- Authorization combines role permissions and fine-grained action checks.
- Workspace visibility and API access use the same permission vocabulary.
- High-risk actions may require elevated permissions even within the same role family.

## 11. Observability And Auditability

- Correlation IDs are generated per request and propagated into job runs and downstream writes.
- Structured application logs, job-run logs, and privacy logs share redaction-safe field handling so secrets, tokens, MFA material, and raw identifiers are never emitted in plaintext.
- Audit events capture actor, role, action, resource type, resource ID, summary, and correlation ID.
- Privacy logs explicitly capture protected read access.
- Monitoring dashboards expose p95 latency, error rate, job health, import failures, and reconciliation exceptions.

## 12. Failure Handling Expectations

- Validation failures return structured, user-safe messages.
- State-machine rejections are explicit and never silently coerced.
- Duplicate payment reference processing is idempotent and returns a duplicate outcome instead of double-posting.
- Import failures are quarantined by run and row with recoverable error reporting.
- Job failures do not mutate partial results without durable run-state evidence.

## 13. Suggested Package Structure

```text
frontend/
  src/
    app/
    modules/
      auth/
      inventory/
      orders/
      billing/
      operations/
      audit/
      flags/
backend/
  src/
    modules/
      auth/
      admin/
      inventory/
      orders/
      billing/
      payments/
      operations/
      training/
      audit/
      flags/
      data-cleansing/
    jobs/
    middleware/
    shared/
shared/
  contracts/
  enums/
  utils/
docs/
```

## 14. Open Design Decisions

- Tax jurisdiction and exemption logic.
- Rental pricing formula details, including discounts, deposits, and bundles.
- Inventory reservation timing relative to fulfillment.
- WeChat statement format and notification payload contract.
- Local encryption key storage and rotation policy.
- Preferred scanning mode: USB scanner emulation, camera scanner, or both.
- Environmental import source formats and correction workflow.

## 15. Delivery Recommendation

Build the system in this order:

1. Auth, RBAC, audit, and feature-flag foundation.
2. Warehouse hierarchy and inventory ledger.
3. Orders and lifecycle enforcement.
4. Billing, payments, and reconciliation.
5. Operations enablement and training.
6. Audit explorer, monitoring, and data cleansing.

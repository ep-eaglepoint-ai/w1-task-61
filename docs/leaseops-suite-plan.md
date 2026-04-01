# LeaseOps Inventory & Billing Management Suite Plan

## 1. Overview

- **Product**: Offline-first LeaseOps inventory, order, billing, and compliance suite for multi-warehouse rental operations.
- **Frontend**: Vue.js desktop-first web application with English UI and role-based workspaces.
- **Backend**: Koa REST APIs over the local network.
- **Database**: MySQL as the system of record for transactional and audit data.
- **Operating model**: Local-network deployment, no cloud dependency, no outbound payment-network calls.

## 2. Primary Goals

1. Preserve strict traceability from stock movement to customer order to billing and collection.
2. Enforce domain rules through server-side state machines, validations, and transactional boundaries.
3. Support reliable offline operations, reproducible billing runs, and audit-grade historical reconstruction.
4. Deliver role-specific workflows for administrators, operations, warehouse, billing, customer service, and auditors.

## 3. Bounded Contexts

### 3.1 Identity, Security, and Access

- Local JWT/session auth service with refresh/session management.
- Role-based permissions for Administrator, Operations Manager, Warehouse Clerk, Billing Specialist, Customer Service Agent, and Auditor.
- TOTP MFA with first-login enrollment, self-service rotation, and admin reset for recovery.
- Password policy: minimum 12 characters with complexity checks.
- Idle timeout: 30 minutes.
- Lockout: 15 minutes after 5 failed attempts.
- Admin device-session revocation.
- Browser CSRF protection plus signed API requests with nonce and 5-minute replay window.
- Sensitive field encryption at rest and masked display in UI.
- Privacy access logging for protected-field views.

### 3.2 Organization, Locations, and Inventory Ledger

- Warehouse -> zone -> bin hierarchy.
- Item catalog with batch/serial support, unit conversion, and condition/status handling.
- Inventory stored as immutable ledger entries rather than mutable quantity records only.
- Real-time quantity availability projections per bin and status.
- Movement workflow supports scan/select, reason codes, and conflict prompts when a move would push a bin below zero.
- Daily 2:00 AM local snapshots for historical stock reconstruction.
- Audit views for point-in-time quantity, lineage, discrepancy analysis, and movement history.

### 3.3 Orders and Customer Service Workflow

- Guided order lifecycle: `create -> pay -> ticket/fulfill -> complete`, with branch actions for `cancel`, `reschedule`, and `refund`.
- Immutable operation timeline capturing actor, action, reason, and timestamps.
- Fee breakdown, tax display, and policy reminders on each order.
- Reschedule blocked within 24 hours of start time.
- Cancellation free within 15 minutes of creation; otherwise 10% service fee capped at $50.00.
- Fulfillment links order lines to inventory reservations/issues for full traceability.

### 3.4 Billing, Payments, and Fund Ledger

- Bill types: initial, recurring monthly, supplemental, penalties.
- Monthly generation run at 12:05 AM on the 1st with 7-day due date.
- Late fee: 1.5% per month after 5-day grace period, minimum $5.00.
- Receipts and invoice records generated from finalized postings.
- Payment reconciliation supports offline cash/check/card entries.
- WeChat Pay handled by statement-file import and locally received notification payloads only.
- Duplicate payment-reference detection with explicit idempotency feedback.
- Strict transactional posting into fund ledger, bill balances, and reconciliation logs.

### 3.5 Operations Enablement

- In-app announcements and campaigns with role/tag/persona visibility rules.
- User tags and personas for targeting and segmentation.
- Question bank and test paper management for internal training.
- Profile-completeness tracking with prompts until required fields reach 90%.

### 3.6 Feature Flags, Auditing, and Monitoring

- Feature flags with user-group and percentage rollouts.
- A/B configuration support for UI experiments.
- Fast rollback and traceable configuration history.
- Unified audit log for domain actions, security actions, privacy access, flag changes, and job runs.
- Local runtime monitoring for p95 latency and error rate, correlated with audit events.

### 3.7 Data Cleansing and Warehouse Environment Model

- Internal pipeline for field mapping, unit normalization, timezone alignment, outlier handling, and missing-value imputation.
- Unified warehouse-environment model for temperature, humidity, wind speed, and precipitation with quality tags.
- Offline reporting inputs with provenance and transform history.

## 4. Suggested Solution Architecture

### 4.1 Frontend

- Vue 3 + TypeScript + Vite.
- Pinia for domain stores.
- Vue Router for role-aware workspace navigation.
- Component architecture split by business domain, not by generic CRUD screens.
- Shared app shell with workspace switcher, alerts, task queue, and audit-aware activity surfaces.
- Optimistic UI only where server conflict resolution is deterministic; otherwise use server-confirmed updates.

### 4.2 Backend

- Koa + TypeScript monolith with clear domain modules.
- REST-style APIs grouped by bounded context.
- Service layer enforces validation, state transitions, idempotency, and audit emission.
- Repository layer handles MySQL access and transaction scopes.
- Background job runner inside the same deployment for snapshots, bill generation, penalties, monitoring rollups, and cleansing pipelines.

### 4.3 Storage

- MySQL OLTP schema for users, permissions, locations, items, inventory ledgers, orders, bills, fund ledgers, feature flags, audit logs, and training content.
- Append-only tables where traceability matters most: inventory ledger, order timeline, bill run log, fund ledger, privacy access log, flag history.
- Snapshot tables for daily inventory and aggregated monitoring metrics.
- Encryption strategy for sensitive columns using app-managed keys or KMS-equivalent local secret material.

### 4.4 Integration Style

- No external SaaS dependencies in runtime path.
- Local file-drop/import subsystem for WeChat statements and environmental data feeds.
- Local webhook-like endpoint for WeChat notifications inside trusted network segment.
- Structured error contract shared across frontend and backend.

## 5. Core State Machines

### 5.1 Inventory Movement

- Inventory statuses: `in_stock`, `issued`, `in_transit`, `scrapped`.
- Every movement records source location/status, destination location/status, quantity, batch/serial, reason code, actor, and correlation reference.
- Validation rules:
  - source bin/status balance cannot go negative;
  - serial-controlled items move as quantity 1 with unique identity;
  - scrapped stock is terminal unless a supervised correction flow is introduced later;
  - issue and return flows must reference order or operational reason.

### 5.2 Order Lifecycle

- Draft/create -> payment pending -> paid -> ticketed/fulfilled -> active/completed.
- Alternative transitions:
  - cancel from early stages according to fee rule window;
  - reschedule only before the 24-hour cutoff;
  - refund only through approved post-payment flow with bill/fund impact;
  - fulfillment blocked if inventory reservation or issue validation fails.

### 5.3 Billing Lifecycle

- Bill scheduled -> generated -> issued -> partially paid/paid -> overdue -> penalized -> closed/waived.
- Penalty generation references original bill, grace-period evaluation, and prior penalties to keep outcomes reproducible.

## 6. Major Data Entities

- `users`, `roles`, `permissions`, `user_sessions`, `mfa_secrets`
- `warehouses`, `zones`, `bins`, `items`, `item_batches`, `serials`
- `inventory_ledger_entries`, `inventory_snapshots`, `reason_codes`
- `customers`, `orders`, `order_lines`, `order_timeline`, `order_pricing`
- `reservations`, `fulfillment_tickets`, `returns`, `refunds`
- `billing_schedules`, `bills`, `bill_lines`, `bill_runs`, `penalty_runs`
- `payment_postings`, `payment_references`, `receipts`, `invoices`, `fund_ledger_entries`, `reconciliation_runs`
- `announcements`, `campaigns`, `user_tags`, `personas`
- `question_bank`, `test_papers`, `test_paper_items`, `staff_assessments`
- `feature_flags`, `feature_flag_rules`, `feature_flag_history`, `experiments`
- `audit_logs`, `privacy_access_logs`, `monitoring_rollups`
- `environment_raw_imports`, `environment_normalized_records`, `quality_tags`

## 7. API Surface by Module

- `POST /auth/*`: login, refresh, logout, MFA verify, lockout handling.
- `GET|POST /admin/users/*`: user lifecycle, sessions, roles, device revocation.
- `GET|POST /locations/*`: warehouse hierarchy and inventory placement metadata.
- `GET|POST /inventory/*`: movements, balances, snapshots, discrepancy review.
- `GET|POST /orders/*`: create, price, pay, fulfill, reschedule, cancel, refund, timeline.
- `GET|POST /billing/*`: schedules, generation runs, bills, penalties, receipts, invoices.
- `GET|POST /payments/*`: offline postings, statement imports, notifications, reconciliation.
- `GET|POST /operations/*`: announcements, campaigns, tags, personas.
- `GET|POST /training/*`: question bank, test papers, assessments.
- `GET /audit/*`: domain audit trails, privacy access logs, monitoring views.
- `GET|POST /flags/*`: flag rules, experiments, rollout history, rollback.
- `POST /data-cleansing/*`: import, normalize, validate, review quality tags.

## 8. Recommended Delivery Phases

### Phase 0 - Foundation

- Create monorepo or two-package workspace (`frontend`, `backend`, shared types/contracts).
- Establish coding standards, env management, local secrets strategy, migration tooling, and audit/error envelope.
- Set up CI for local build/test/lint even if deployment stays offline.

### Phase 1 - Security and Admin Core

- Implement auth, RBAC, session management, MFA, nonce signing, CSRF, and audit baseline.
- Build admin workspace for users, roles, sessions, and feature flags.

### Phase 2 - Inventory and Warehouse Operations MVP

- Deliver location hierarchy, item catalog, inventory ledger, move workflow, non-negative validation, and live balance views.
- Add daily snapshot job and historical traceability screens.

### Phase 3 - Order Management MVP

- Deliver customer, order, pricing, payment-pending flow, timeline, cancellation/reschedule rules, and fulfillment linkage to inventory.

### Phase 4 - Billing and Reconciliation

- Add billing schedules, bill generation jobs, penalties, receipts/invoices, offline payment posting, WeChat import/notification handling, and idempotency messaging.

### Phase 5 - Operations Enablement

- Add announcements, campaigns, personas/tags, profile completeness prompts, and training/test-paper tools.

### Phase 6 - Audit, Monitoring, and Data Quality

- Expand auditor workspace, privacy access reports, monitoring dashboards, and environmental data-cleansing pipeline.

### Phase 7 - Hardening and UAT

- Performance tuning, reconciliation edge cases, failure-mode drills, security review, local deployment packaging, and user acceptance testing.

## 9. Cross-Cutting Rules to Lock Early

- Money stored as integer minor units.
- All business timestamps stored in UTC with explicit local-time interpretation rules for jobs and cutoffs.
- All state transitions handled server-side and recorded in immutable timelines/ledgers.
- No destructive updates for traceability-critical data; use append-only event/ledger patterns plus derived projections.
- Shared error model: code, message, details, retriable flag, correlation ID.
- Every privileged or privacy-sensitive read/write action emits an audit event.

## 10. Main Risks and Open Decisions

1. **Tax rules**: jurisdiction and exemption logic are not yet specified.
2. **Rental pricing model**: duration, deposit, discount, and bundle behavior need exact rules.
3. **WeChat formats**: statement-file schema and local notification payload contract must be fixed early.
4. **Inventory reservation model**: soft reservation vs immediate issue at fulfillment needs a final decision.
5. **Encryption approach**: local key storage/rotation policy must be defined before protected-field implementation.
6. **Scanning hardware flow**: browser camera scanning vs USB scanner keyboard-emulation needs confirmation.
7. **Environment data ingestion**: source files, frequency, and correction workflow need definition.
8. **Reporting scope**: operational dashboards vs export packs for auditors/accounting should be prioritized.

## 11. Recommended Next Specs

1. Domain event and audit model.
2. Inventory ledger schema and movement rules.
3. Order lifecycle and pricing/cancellation policy engine.
4. Billing engine and payment reconciliation design.
5. Authentication, signed-request, and session-security design.
6. Feature flag and rollout governance model.

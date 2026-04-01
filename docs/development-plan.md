# LeaseOps Development Plan

## 1. Purpose

This document turns the approved product requirements into an execution plan. The main rule for delivery is simple: no feature implementation starts until the module breakdown and system boundaries are reviewed and accepted.

## 2. Planning Priorities

The planning work focuses on these design-control areas:

1. system overview and architecture choice
2. module breakdown
3. domain and data model
4. interface contracts
5. failure paths
6. state transitions
7. permission boundaries
8. logging strategy
9. test strategy
10. Docker execution assumptions

## 3. Architecture Choice

## 3.1 Chosen Architecture

- Frontend: Vue 3 + TypeScript + Vite desktop-first web app.
- Backend: Koa + TypeScript modular monolith.
- Database: MySQL.
- Runtime model: local-network deployment, fully offline-capable.
- Packaging: Docker Compose for local and on-prem execution.

## 3.2 Why A Modular Monolith First

- The product has many tightly related business workflows that share traceability, audit, and security concerns.
- Strong transaction boundaries are easier to enforce in a single backend process and one primary database.
- Offline operation and local deployment favor simpler operational topology over early microservice distribution.
- Clear internal module boundaries still allow later extraction if scale or deployment requirements change.

## 3.3 Architectural Constraints

- No outbound runtime dependency for payments or reporting.
- All state transitions are server-authoritative.
- All traceability-critical records are append-only.
- All money and billing logic must be reproducible from stored records.

## 4. Pre-Implementation Review Gate

Implementation may begin only after this review gate passes.

## 4.1 Review Inputs

- `docs/design.md`
- `docs/api-spec.md`
- `docs/development-plan.md`
- planned `docs/data-model.md`
- planned `docs/state-machines.md`
- planned `docs/permission-matrix.md`

## 4.2 Review Questions

- Are modules separated by domain responsibility rather than by generic CRUD?
- Are domain entities and write models clear enough to avoid schema churn during implementation?
- Are frontend-backend contracts explicit enough to scaffold types safely?
- Are major failure paths and recovery expectations known before coding?
- Are state transitions defined server-side for all critical flows?
- Are permission boundaries and privacy-log triggers clear?
- Does the logging strategy support audit, debugging, and operational accountability?
- Does the test plan cover policy rules, ledger correctness, and imports?
- Are Docker runtime assumptions realistic for local-network offline deployment?

## 4.3 Exit Criteria

- Module list approved.
- Domain model approved.
- API contract reviewed for naming and consistency.
- State-machine definitions approved for inventory, orders, billing, and payments.
- Permission model approved for all six roles.
- Logging and test strategy approved.
- Docker topology accepted.

## 5. Module Breakdown

## 5.1 Backend Modules

| Module | Responsibility | Main Writes | Main Reads |
| --- | --- | --- | --- |
| `auth` | login, MFA, JWT, session, lockout, request signing | users, sessions, MFA, login attempts | current identity, active sessions |
| `admin` | user lifecycle, role assignment, device revocation | users, role assignments | user and session admin views |
| `inventory` | warehouse hierarchy, item master, stock ledger, snapshots | locations, items, ledger, snapshots | balances, ledger history, point-in-time views |
| `orders` | customer records, order lifecycle, fulfillment/timeline | customers, orders, order timeline, fulfillment tickets | order detail, pricing, policy status |
| `billing` | schedules, bills, penalties, receipts, invoices | billing schedules, bills, bill lines, run records | bill aging, bill detail, issue status |
| `payments` | offline postings, WeChat imports, notifications, reconciliation | payments, references, reconciliation runs, fund ledger | payment detail, reconciliation exceptions |
| `operations` | announcements, campaigns, tags, personas, profile prompts | announcements, campaigns, targeting metadata | visible content, profile completeness |
| `training` | question bank, test papers, assessments | questions, test papers, assessments | training content and results |
| `flags` | feature flags, experiments, rollout history | flags, rules, history | resolved rollout configuration |
| `audit` | audit logs, privacy access, monitoring rollups | audit events, privacy access logs, metrics | searchable audit and monitoring views |
| `data-cleansing` | imports, mappings, normalization runs, quality tags | raw imports, normalized records, run logs | environment records, quality summaries |
| `shared` | errors, types, base middleware, utils | none | shared contracts and primitives |

## 5.2 Frontend Modules

| Module | Responsibility |
| --- | --- |
| `app-shell` | navigation, session state, notifications, flag bootstrap |
| `auth-workspace` | login, MFA, session handling, access bootstrap |
| `admin-workspace` | users, roles, sessions, feature management |
| `inventory-workspace` | hierarchy views, scan/move workflow, stock history, snapshots |
| `orders-workspace` | customer and order management, timeline, scheduling actions |
| `billing-workspace` | bills, postings, receipts, invoices, reconciliation console |
| `operations-workspace` | announcements, campaigns, tags, personas, profile prompts |
| `training-workspace` | question bank, test papers, assessment views |
| `audit-workspace` | audit search, privacy access review, monitoring dashboards |
| `shared-ui` | tables, detail panels, money/date displays, permission guards |

## 5.3 Internal Dependency Rules

- `orders` may request inventory reservation or issue behavior through explicit services, not direct table writes.
- `billing` owns bill generation and bill state; `orders` must not mutate bill balances directly.
- `payments` owns payment postings and reconciliation; `billing` consumes posted-payment outcomes.
- `audit` receives events from all modules but does not own domain decisions.
- `shared` may be imported by all modules; domain modules must not become a second shared dumping ground.

## 6. Domain And Data Model Planning

## 6.1 Core Aggregate Candidates

- User
- Session
- Warehouse hierarchy node set
- Item
- Inventory movement
- Inventory snapshot
- Customer
- Order
- Fulfillment ticket
- Billing schedule
- Bill
- Payment posting
- Reconciliation run
- Announcement
- Test paper
- Feature flag
- Audit event
- Environment import run

## 6.2 Write Model Principles

- Use append-only writes for ledgers, timelines, run logs, and audits.
- Keep operational projections separate from reconstructible source records.
- Use explicit foreign-key links for traceability between inventory, orders, bills, and funds.
- Persist policy inputs used at decision time when later recalculation may differ.

## 6.3 Required Data-Model Deliverables

- table list with ownership by module
- aggregate boundaries and transactional scopes
- naming conventions for IDs, enums, and timestamps
- index plan for ledger lookup, point-in-time replay, bill aging, and audit search
- encryption and masking annotations for sensitive columns

## 7. Interface Contract Planning

## 7.1 External Contracts

- browser to backend REST API
- local file-import contract for WeChat statements
- local notification-payload contract for WeChat events
- environmental data import contract

## 7.2 Internal Contracts

- DTOs per module for create/update/query flows
- shared error envelope
- pagination and filter contract
- job run status contract
- audit event contract
- permission-check result contract

## 7.3 Contract Artifacts To Produce Before Build

- request and response schemas for critical endpoints
- enum catalog for statuses and role keys
- import row validation schemas
- shared TypeScript types generated or mirrored from API contracts

## 8. Failure Paths Planning

Failure handling must be specified before coding for these paths:

- invalid login, MFA failure, lockout, expired session
- request replay, bad signature, CSRF rejection
- inventory shortfall during movement
- duplicate payment reference detection
- bill-generation partial failure
- reconciliation mismatch between statement and internal records
- reschedule blocked by 24-hour rule
- cancellation fee calculation conflict
- import parsing and normalization errors
- background job retry and quarantine behavior

For each path we need:

- trigger condition
- user-facing error code and message
- side effects allowed or forbidden
- audit/log emission
- retry or operator recovery action

## 9. State Transition Planning

## 9.1 Must-Be-Specified State Machines

- inventory movement status handling
- order lifecycle
- fulfillment ticket lifecycle
- bill lifecycle
- payment posting and reconciliation lifecycle
- feature flag rollout lifecycle
- import and cleansing run lifecycle

## 9.2 State-Machine Deliverables

- allowed transitions
- blocked transitions and reasons
- transition side effects
- audit events emitted per transition
- permission required for each transition

## 10. Permission Boundary Planning

## 10.1 Permission Model

Define permissions as action-level capabilities, then assign them to roles. Avoid coding directly against role names in feature logic.

Example capability groups:

- `users.read`, `users.manage`, `sessions.revoke`
- `inventory.read`, `inventory.move`, `inventory.snapshot.read`
- `orders.read`, `orders.create`, `orders.reschedule`, `orders.cancel`, `orders.refund`
- `billing.read`, `billing.generate`, `billing.issue`, `billing.waive`
- `payments.post`, `payments.reconcile`, `payments.import_wechat`
- `operations.publish`, `training.manage`
- `audit.read`, `privacy.read`, `flags.manage`

## 10.2 Boundary Rules

- UI only shows actions the user can perform.
- API always rechecks permission regardless of UI behavior.
- Sensitive fields require separate protected-read capability where needed.
- Privacy log emission happens when protected values are revealed, not merely when the base record is listed.

## 11. Logging Strategy

## 11.1 Log Types

- application logs for operational debugging
- audit logs for business and security actions
- privacy access logs for protected reads
- job logs for batch execution
- metrics rollups for latency and error rate

## 11.2 Required Log Fields

- timestamp
- level
- module
- action
- actor ID if available
- role set if available
- correlation ID
- resource type and ID
- outcome
- reason or error code

## 11.3 Logging Rules

- Never log raw secrets, passwords, TOTP seeds, or full protected identifiers.
- Use structured JSON logs.
- Emit audit events from application services so both UI and job actions are covered.
- Keep privacy access logs queryable by actor, field group, and resource.

## 12. Test Strategy

## 12.1 Test Layers

- unit tests for policy rules, calculators, and validators
- service tests for state transitions and transaction boundaries
- repository tests for ledger replay, snapshot reconstruction, and query correctness
- API contract tests for request and response shape
- frontend component tests for permission-driven UI and policy messaging
- end-to-end tests for critical workflows

## 12.2 Critical Automated Scenarios

- inventory move success and shortfall rejection
- order create, pay, reschedule allowed, reschedule blocked
- cancellation within free window and after-fee window
- monthly bill generation and penalty application
- duplicate payment reference rejection with idempotent response
- WeChat statement import with valid, duplicate, and invalid rows
- privacy access log creation on protected data reveal
- feature-flag rollout by group and rollback behavior

## 12.3 Manual Or UAT Focus Areas

- dense desktop workflows and keyboard efficiency
- scanner input handling
- import-review usability
- auditor traceability flows across inventory, orders, and funds

## 13. Docker Execution Assumptions

## 13.1 Runtime Topology

- `frontend` container for built Vue assets or dev server in development
- `backend` container for Koa API and job runner
- `mysql` container for persistent storage

## 13.2 Assumptions

- Deployment target has stable local time configuration and correct timezone.
- Persistent volumes are available for MySQL data, uploaded/imported files, and retained logs if needed.
- Local network clients can reach the backend and frontend by configured hostnames.
- Outbound internet can be disabled without breaking runtime behavior.
- WeChat statement files and local notification payloads are injected from trusted internal sources.

## 13.3 Open Docker Decisions

- whether job runner lives inside `backend` or as a separate `worker` container
- whether file imports use shared volume, direct upload, or both
- backup and restore process for MySQL volumes in offline environments

## 14. Execution Sequence

## 14.1 Phase 0: Planning And Design Lock

Goal: finish all design artifacts and approve structure before feature work.

Implementation scope:

- finalize module breakdown
- write `docs/data-model.md`
- write `docs/state-machines.md`
- write `docs/permission-matrix.md`
- review logging, testing, and Docker assumptions

Test and verification pass:

- architecture review completed
- cross-document consistency review completed
- implementation exit criteria approved

## 14.2 Phase 1: Foundation And Persistence Baseline

Goal: establish the shared execution baseline used by every later module.

Implementation scope:

- scaffold workspace structure
- add shared contracts and error model
- add environment loading and runtime config management
- add MySQL integration, migrations, and seed framework
- add base auth/request middleware shells, audit baseline, and local bootstrap plumbing
- wire Docker Compose and local environment bootstrap
- implement Tailwind CSS and shadcn-style frontend primitives for the baseline app shell
- add Playwright coverage for current critical scaffold flows

Test and verification pass:

- local typecheck, test, and build pass
- migration up/down verification passes
- backend health and bootstrap endpoints pass in Docker
- frontend bootstrap shell loads against live backend

## 14.3 Phase 2: Identity And Admin Core

Goal: secure the platform before domain workflows are added.

Implementation scope:

- login, refresh, logout, MFA, lockout, idle timeout
- JWT issuance, session persistence, device revocation
- RBAC capability evaluation
- nonce signing and CSRF enforcement
- admin user/session management APIs and screens
- client-side access-token memory storage with cookie-backed refresh behavior
- managed-user provisioning driven from admin workspace and Docker-provided bootstrap administrator credentials

Test and verification pass:

- auth and permission unit/service/API tests pass
- blocked access and replay failure paths verified
- privacy masking for protected fields verified
- Docker stack supports full login/bootstrap/admin flow

## 14.4 Phase 3: Inventory Core

Goal: deliver a traceable, non-negative stock foundation.

Implementation scope:

- warehouse, zone, bin hierarchy
- item master and tracking modes
- inventory ledger writes and balance projections
- movement validation and conflict responses
- daily inventory snapshot job and point-in-time query support
- authenticated inventory workspace with movement form, balance views, and snapshot trigger

Test and verification pass:

- movement success and shortfall rejection tests pass
- ledger replay and snapshot reconstruction tests pass
- UI workflow shows updated balances and conflict prompts
- Docker verification includes movement API and frontend workflow smoke test

## 14.5 Phase 4: Orders And Fulfillment

Goal: deliver customer service workflows with policy-safe transitions.

Implementation scope:

- customer records and protected fields
- order create/edit flows
- pricing snapshots and policy reminders
- reschedule, cancel, refund policy handling
- fulfillment tickets and inventory linkage

Test and verification pass:

- lifecycle transition tests pass
- 24-hour reschedule cutoff verified
- cancellation fee window verified
- end-to-end create -> pay -> ticket -> fulfill flow passes

Current implementation status:

- complete
- protected customer intake, order pricing snapshots, fulfillment ticket allocation, cancellation/refund rules, and inventory-linked issue moves are implemented
- supporting notes live in `docs/phase-4-orders.md`

## 14.6 Phase 5: Billing Engine

Goal: make bill generation and penalties reproducible and explainable.

Implementation scope:

- billing schedules
- monthly bill generation runs
- supplemental and penalty bill logic
- receipts and invoice records

Test and verification pass:

- monthly generation and due-date tests pass
- late-fee calculation tests pass
- bill aging and issuance flows verified in API and UI
- run logs and audit traces verified

Current implementation status:

- complete
- billing schedules, monthly and penalty runs, generated and issued bills, invoice issuance, and waiver receipts are implemented
- supporting notes live in `docs/phase-5-billing.md`

## 14.7 Phase 6: Payments And Reconciliation

Goal: close the cash collection loop without live network dependencies.

Implementation scope:

- offline cash/check/card postings
- idempotency and duplicate reference registry
- WeChat statement imports and local notifications
- reconciliation runs, exceptions, and fund ledger entries

Test and verification pass:

- duplicate payment reference handling verified
- import parsing and reconciliation exception tests pass
- bill balance and fund ledger consistency verified
- Docker verification includes import and reconcile smoke path

Current implementation status:

- complete
- offline payment posting, duplicate reference protection, structured statement imports, matched WeChat notifications, reconciliation runs, payment receipts, and fund ledger entries are implemented
- supporting notes live in `docs/phase-6-payments.md`

## 14.8 Phase 7: Operations Enablement

Goal: add internal communication and training features.

Implementation scope:

- announcements and campaigns
- tags and personas
- question bank and test papers
- profile completeness prompts

Test and verification pass:

- permission and visibility rules pass
- profile completeness prompt behavior verified
- authoring and read workflows verified in UI

Current implementation status:

- complete
- announcements, campaigns, training questions, test papers, and backend-derived profile completeness prompts are implemented
- supporting notes live in `docs/phase-7-operations.md`

## 14.9 Phase 8: Audit, Flags, Monitoring, And Data Cleansing

Goal: complete accountability, rollout control, and normalized environment reporting.

Implementation scope:

- audit explorer and privacy access review
- feature flags and experiment rules
- local p95 latency and error-rate monitoring
- warehouse-environment import, normalization, and quality tags

Test and verification pass:

- privacy access logging verified
- feature rollback and targeting rules verified
- monitoring rollup generation verified
- data-cleansing pipeline tests pass with valid and invalid inputs

Current implementation status:

- complete
- audit log reading, feature flag lifecycle, request-metric-backed monitoring rollups, readiness reporting, and environment cleansing runs are implemented
- supporting notes live in `docs/phase-8-governance.md`

## 14.10 Phase 9: Hardening And Release Readiness

Goal: make the system operationally safe for broader rollout.

Implementation scope:

- performance tuning
- security review and fixes
- backup/restore procedures
- Docker/runtime hardening
- UAT support and release checklist completion

Test and verification pass:

- full regression suite passes
- Docker deployment verification passes from clean environment
- backup/restore drill succeeds
- UAT sign-off completed

Current implementation status:

- complete
- backup and restore scripts, release-readiness documentation, security review notes, and backend readiness reporting are implemented
- supporting notes live in `docs/phase-9-hardening.md`

## 15. Execution Todos

1. Complete Phase 1 with migrations, persistence, and shared runtime plumbing.
2. Complete Phase 2 with auth, RBAC, sessions, and admin controls.
3. Complete Phase 3 with inventory ledger, movement validation, and snapshots.
4. Maintain cross-module polish and fix any remaining backend-to-frontend surface gaps.

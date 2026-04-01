# Questions

This file records only prompt ambiguities that materially affect implementation.

The current question set was rebuilt from a fresh prompt decomposition pass covering explicit requirements, implied constraints, user flows, business flows, data relationships, edge conditions, and security boundaries.

## 1. Role-permission boundaries across the six workspaces

1. what sounded ambiguous

   The prompt defines six roles - Administrator, Operations Manager, Warehouse Clerk, Billing Specialist, Customer Service Agent, and Auditor - but it does not provide a precise permission matrix for which role can view, create, approve, adjust, refund, reconcile, revoke sessions, or view protected data.

2. how it was understood

   The system should default to least-privilege, role-specific workspaces. Administrator owns system-wide administration. Operations Manager owns announcements, campaigns, tags, training content, and operational oversight. Warehouse Clerk owns stock movements and inventory execution. Billing Specialist owns bills, receipts, payment reconciliation, and financial posting. Customer Service Agent owns customer orders and policy-driven lifecycle actions. Auditor is read-only across audit-relevant records.

3. how it was solved

   I will design a strict RBAC matrix with route- and action-level permissions. Sensitive data viewing will be masked by default and additionally logged. Administrator can manage users, roles, sessions, feature flags, and security settings. Auditor will have read-only access to ledgers, timelines, logs, and reports without operational mutation privileges.

## 2. Relationship between order lifecycle, rental schedule, and recurring billing

1. what sounded ambiguous

   The prompt combines an order lifecycle (`create`, `pay`, `ticket/fulfill`, `cancel`, `reschedule`, `refund`) with automatically generated initial, recurring monthly, supplemental, and penalty bills, but it does not explicitly define whether every order is a time-bounded rental contract, which events generate which bills, or whether the `pay` step settles only the initial charge or the broader account balance.

2. how it was understood

   Orders represent rental engagements with scheduled service periods. The order lifecycle governs operational state, while billing is a related but separate financial subsystem. The `pay` step covers required upfront payment or deposit behavior, and recurring or supplemental obligations continue through bill schedules and fund-ledger entries.

3. how it was solved

   I will model order state separately from bill state. Orders will carry scheduled start information used by the reschedule and cancellation rules. Initial bills will be associated with order activation, while recurring, supplemental, and penalty bills will be generated and tracked independently under reproducible billing schedules.

## 3. Negative inventory conflict behavior and correction workflow

1. what sounded ambiguous

   The prompt requires a clear conflict prompt when a move would drive a bin below zero, but it does not state whether a privileged operator may override the move, whether the move should always fail, or how discrepancy correction should happen afterward.

2. how it was understood

   Standard movement flows should not permit negative on-hand quantities. The conflict prompt is there to explain why the move cannot proceed and to direct the user toward corrective action rather than to permit a hidden override.

3. how it was solved

   I will hard-block ledger commits that would make the source bin negative. The UI will show the projected deficit immediately. Any inventory correction will be handled through a separate, explicitly auditable adjustment flow with reason codes rather than by overriding the movement itself.

## 4. Tax applicability and pricing-rule configuration

1. what sounded ambiguous

   The prompt requires fee breakdowns and taxes "when applicable," but it does not define tax jurisdictions, whether taxability depends on item, warehouse, customer, or order type, or whether tax rules are fixed or configurable.

2. how it was understood

   Tax behavior should be configurable and explainable rather than hardcoded to one jurisdiction. Some orders may be taxable and others may not be, depending on internal configuration.

3. how it was solved

   I will treat tax as a local configuration-driven rule set applied during pricing and bill generation. Orders and bills will store the actual tax calculation inputs and outputs used at the time so fee breakdowns remain reproducible and auditable even if configuration changes later.

## 5. Offline WeChat Pay ingestion contract

1. what sounded ambiguous

   The prompt clearly forbids outbound network calls and allows local statement-file import plus locally received notification payloads, but it does not define the accepted statement formats, payload schema, or whether notification authenticity is expected to be validated locally.

2. how it was understood

   WeChat Pay is an offline reconciliation adapter, not a live gateway integration. The system must ingest imported statements and local notifications, reconcile them against internal records, prevent duplicate application of the same payment reference, and preserve a full audit trail.

3. how it was solved

   I will design the integration around versioned local import adapters, starting with CSV and JSON statement ingestion plus a locally exposed notification-ingest API. Duplicate references will be idempotently rejected with explicit feedback. If signature metadata is present on imported notifications, it will be validated locally and recorded for audit.

## 6. Browser-compatible request signing and session security model

1. what sounded ambiguous

   The prompt requires JWT auth, CSRF protection, and signed API requests with nonce and a 5-minute replay window, but it does not specify how a decoupled browser-based Vue client is expected to produce request signatures without external key infrastructure or impossible client secret handling.

2. how it was understood

   The request-signing requirement should complement browser-session security rather than replace it. The browser can participate in request signing if the server issues short-lived session-bound signing material and enforces nonce and replay validation server-side.

3. how it was solved

   I will implement a session-scoped signing scheme layered on top of auth and CSRF protections. The backend will issue short-lived signing material tied to the authenticated session, the client will sign each request with nonce and timestamp headers, and the server will enforce the 5-minute replay window with nonce tracking and clock-skew checks.

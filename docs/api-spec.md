# LeaseOps API Specification

## 1. API Style

This document is a living contract and must be updated as implementation evolves. It should remain aligned with `docs/design.md`, `docs/test-strategy.md`, `docs/test-coverage.md`, and the supporting planning docs.

- Protocol: HTTP over local network.
- Style: REST-style JSON APIs.
- Base path: `/api/v1`.
- Encoding: `application/json; charset=utf-8` unless an endpoint explicitly accepts file upload.
- Time format: ISO 8601 UTC timestamps.
- Money format: integer minor units plus currency code.

Example money object:

```json
{
  "amount_minor": 5000,
  "currency": "USD"
}
```

## 2. Security Contract

## 2.1 Required Headers

For authenticated API requests:

- `Authorization: Bearer <access_token>`
- `X-LeaseOps-Nonce: <unique_nonce>`
- `X-LeaseOps-Timestamp: <unix_epoch_ms>`
- `X-LeaseOps-Signature: <request_signature>`
- `X-Correlation-Id: <optional_client_correlation_id>`

For browser session flows that rely on cookies:

- `X-CSRF-Token: <csrf_token>`

For idempotent create/post actions where supported:

- `Idempotency-Key: <client_generated_key>`

## 2.2 Replay Rules

- Nonce values must be unique within a 5-minute replay window.
- Requests older than 5 minutes are rejected.
- Signature mismatch returns `401`.
- Replay detection returns `409` with an explicit replay error code.

## 3. Standard Response Shape

Success:

```json
{
  "data": {},
  "meta": {
    "correlation_id": "req_123",
    "timestamp": "2026-03-28T12:00:00Z"
  }
}
```

Error:

```json
{
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "Inventory move would make the source balance negative.",
    "details": {
      "item_id": "item_123",
      "bin_id": "bin_001",
      "available_qty": 2,
      "requested_qty": 5,
      "shortfall_qty": 3
    },
    "retriable": false
  },
  "meta": {
    "correlation_id": "req_123",
    "timestamp": "2026-03-28T12:00:00Z"
  }
}
```

## 4. Common Error Codes

| Code | Meaning |
| --- | --- |
| `AUTH_REQUIRED` | Missing or invalid authentication |
| `FORBIDDEN` | Authenticated but not authorized |
| `CSRF_INVALID` | CSRF token failed validation |
| `REQUEST_SIGNATURE_INVALID` | Signature mismatch |
| `REQUEST_REPLAY_DETECTED` | Nonce or timestamp replay rejected |
| `VALIDATION_ERROR` | Field or shape validation failed |
| `ACCOUNT_LOCKED` | Login blocked after repeated failed attempts |
| `STATE_TRANSITION_BLOCKED` | Requested action is not valid in the current state |
| `INSUFFICIENT_STOCK` | Move would drive source quantity below zero |
| `RESCHEDULE_WINDOW_CLOSED` | Reschedule attempted within 24-hour cutoff |
| `DUPLICATE_PAYMENT_REFERENCE` | Payment reference already processed |
| `CONFLICT` | Versioning or business conflict |
| `NOT_FOUND` | Resource not found |
| `INTEGRITY_ERROR` | Transactional integrity constraint failed |
| `IMPORT_ROW_INVALID` | File import row could not be normalized |

## 5. Pagination And Filtering

Collection endpoints should support:

- `page`
- `page_size`
- `sort_by`
- `sort_order`
- `q`
- domain-specific filters

Legacy callers still receive the existing unpaged array when no pagination parameters are supplied.

When `page` or `page_size` is supplied, the endpoint returns a paged collection object inside `data`:

```json
{
  "data": {
    "items": [],
    "total": 120,
    "page": 1,
    "page_size": 25,
    "total_pages": 5,
    "sort_by": "created_at",
    "sort_order": "desc"
  },
  "meta": {
    "correlation_id": "req_123",
    "timestamp": "2026-03-28T12:00:00Z"
  }
}
```

## 6. Auth And Session APIs

The current scaffold implementation exposes foundation endpoints before auth workflows are built.

### `GET /api/v1/health`

Returns backend service liveness, environment, version metadata, and persistence readiness.

Example:

```json
{
  "data": {
    "status": "ok",
    "service": "LeaseOps Inventory & Billing Management Suite",
    "environment": "production",
    "version": "0.1.0",
    "checks": {
      "database": "up",
      "migrations_applied": 1
    }
  },
  "meta": {
    "correlation_id": "req_123",
    "timestamp": "2026-03-28T12:00:00Z"
  }
}
```

### `GET /api/v1/system/bootstrap`

Returns scaffold bootstrap metadata used by the frontend shell, including environment, app name, available workspace modules, planning document references, and runtime policy.

Each module definition includes:

- `key`
- `label`
- `summary`
- `primaryRole`
- `phase`
- `status` (`live` or `planned`)
- `highlights`

Example runtime policy fields:

```json
{
  "runtime_policy": {
    "env_files_allowed": false,
    "development_configuration": "direct_variables",
    "frontend_ui_stack": ["tailwindcss", "shadcn-style-components"],
    "e2e_framework": "playwright"
  }
}
```

### `POST /api/v1/auth/login`

Authenticate a user with username/password against the local JWT/session auth service. The result is either an authenticated session payload, an MFA verification challenge, or a first-login MFA enrollment challenge.

Request:

```json
{
  "username": "admin01",
  "password": "StrongPassword123!"
}
```

Success response:

```json
{
  "data": {
    "login_status": "mfa_required",
    "mfa_ticket": "mfa_tkt_123"
  },
  "meta": {
    "correlation_id": "req_123",
    "timestamp": "2026-03-28T12:00:00Z"
  }
}
```

or

```json
{
  "data": {
    "login_status": "authenticated",
    "access_token": "jwt",
    "expires_in_seconds": 1800,
    "csrf_token": "csrf_token",
    "user": {
      "id": "usr_1",
      "display_name": "Admin User",
      "require_mfa": true,
      "mfa_enrolled": true,
      "roles": ["administrator"],
      "permissions": ["users.manage", "audit.read"]
    }
  },
  "meta": {
    "correlation_id": "req_123",
    "timestamp": "2026-03-28T12:00:00Z"
  }
}
```

### `POST /api/v1/auth/mfa/verify`

Verify TOTP after login challenge.

On successful login or MFA verification, the backend also issues:

- an HTTP-only refresh-token cookie
- a readable CSRF cookie matching the returned `csrf_token`

### `POST /api/v1/auth/mfa/enrollment/start`

Authenticated self-service MFA enrollment start. Requires bearer token, CSRF header, nonce, timestamp, and request signature.

Response returns:

- `setup_status: "pending"`
- `mfa_ticket`
- `secret_base32`
- `otpauth_uri`
- `recovery_codes`

### `POST /api/v1/auth/mfa/enrollment/complete`

Complete a pending MFA enrollment using the returned `mfa_ticket` and a valid TOTP code.

### `POST /api/v1/auth/mfa/reset`

Authenticated self-service MFA rotation/reset. Requires bearer token, CSRF header, nonce, timestamp, and request signature and returns a fresh enrollment payload.

### `POST /api/v1/auth/refresh`

Refresh access token using the refresh cookie and matching CSRF header.

### `POST /api/v1/auth/logout`

Revoke current session. Requires bearer token, CSRF header, nonce, timestamp, and request signature.

### `GET /api/v1/auth/me`

Return current identity, permissions, and MFA requirement/enrollment state.

### `GET /api/v1/auth/sessions`

Return active sessions/devices for the current user. This endpoint is self-scope and available to any authenticated user.

### `POST /api/v1/oauth/token`

Local OAuth2-compatible token endpoint.

Supported grants:

- `password`
- `refresh_token`

The password grant issues bearer JWT access tokens plus refresh tokens for trusted-network integrations. Users that still require MFA must complete the browser login flow first.

### `POST /api/v1/oauth/introspect`

Local OAuth2-compatible introspection endpoint for bearer JWT access tokens.

### `POST /api/v1/auth/sessions/{session_id}/revoke`

Revoke a device session. Admin may revoke any user session; regular users may revoke their own.

### `GET /api/v1/admin/users`

Administrator-only user list endpoint. Returns managed users with role assignments, MFA requirement state, and assigned audience tags/personas.

### `POST /api/v1/admin/users`

Administrator-only user creation endpoint. Requires CSRF header and signed request headers.

### `POST /api/v1/admin/users/{user_id}/mfa/reset`

Administrator MFA recovery reset. Clears the enrolled secret but keeps MFA required so the managed user is forced back through enrollment on the next sign-in.

## 7. Admin APIs

### `GET /api/v1/admin/users`

List users with role, status, MFA status, and profile completeness.

### `GET /api/v1/admin/sessions`

List active cross-user device sessions for administrators.

Fields include:

- `id`
- `user_id`
- `username`
- `user_display_name`
- `user_roles`
- `device_label`
- `is_current`
- `last_activity_at`
- `expires_at`
- `revoked_at`

### `POST /api/v1/admin/users`

Create user account.

Core request fields:

```json
{
  "username": "clerk01",
  "display_name": "Warehouse Clerk 01",
  "email": "clerk01@local",
  "roles": ["warehouse_clerk"],
  "password": "StrongPassword123!",
  "require_mfa": false,
  "tag_ids": ["tag_seed_high_priority"],
  "persona_ids": ["persona_seed_dispatch"]
}
```

### `GET /api/v1/admin/users/{user_id}`

Return a single managed user with roles, MFA state, and current audience assignments.

### `PATCH /api/v1/admin/users/{user_id}`

Update mutable profile, password, status, role assignments, and audience tag/persona assignments.

### `POST /api/v1/admin/users/{user_id}/sessions/revoke-all`

Admin revoke all active sessions for a user.

## 8. Location And Inventory APIs

### `GET /api/v1/locations/tree`

Return warehouse -> zone -> bin hierarchy.

### `POST /api/v1/locations/warehouses`

Create warehouse.

### `POST /api/v1/locations/zones`

Create zone under warehouse.

### `POST /api/v1/locations/bins`

Create bin under zone.

### `GET /api/v1/items`

List item master records.

### `POST /api/v1/items`

Create item with tracking mode.

Core request fields:

```json
{
  "sku": "RENT-AC-01",
  "name": "Portable Air Conditioner",
  "tracking_mode": "batch",
  "unit_of_measure": "ea",
  "statuses": ["in_stock", "issued", "in_transit", "scrapped"]
}
```

### `GET /api/v1/inventory/balances`

Query current projected balances by warehouse, zone, bin, item, batch/serial, and status.

Scope notes:

- full-scope roles receive the full authorized balance view
- `billing_specialist` receives only order-linked non-stock balances relevant to billing follow-through
- `customer_service_agent` receives only order-linked non-stock balances tied to orders the current agent created

Query params may include:

- `warehouse_id`
- `zone_id`
- `bin_id`
- `item_id`
- `status`
- `batch_no`
- `serial_no`

### `POST /api/v1/inventory/movements`

Create a validated inventory move.

Request:

```json
{
  "item_id": "item_123",
  "tracking": {
    "batch_id": "batch_001",
    "serial_id": null
  },
  "quantity": 5,
  "from": {
    "warehouse_id": "wh_1",
    "zone_id": "zone_a",
    "bin_id": "bin_01",
    "status": "in_stock"
  },
  "to": {
    "warehouse_id": "wh_1",
    "zone_id": "zone_b",
    "bin_id": "bin_04",
    "status": "in_transit"
  },
  "reason_code": "TRANSFER",
  "reference": {
    "type": "order",
    "id": "ord_123"
  },
  "capture_method": "scanner"
}
```

Success response returns the ledger entry and updated balance summary for affected source and destination bins.

This endpoint now requires:

- bearer authentication
- CSRF header
- nonce
- timestamp
- request signature

Conflict response example:

```json
{
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "Inventory move would make the source balance negative.",
    "details": {
      "available_qty": 2,
      "requested_qty": 5,
      "shortfall_qty": 3,
      "from_bin_id": "bin_01",
      "item_id": "item_123"
    },
    "retriable": false
  },
  "meta": {
    "correlation_id": "req_123",
    "timestamp": "2026-03-28T12:00:00Z"
  }
}
```

### `GET /api/v1/inventory/ledger`

Search ledger entries by location, item, status, reason, reference, actor, and time range.

Limited inventory-read roles receive only order-linked ledger entries inside their allowed order scope.

### `POST /api/v1/inventory/scan`

Resolve raw scanner input into inventory items.

Request:

```json
{
  "scan_input": "]C10012345678905"
}
```

Success returns one of:

- `matched`: exactly one item was resolved and can be applied to the movement form
- `ambiguous`: multiple items share the normalized scan value and operator confirmation is required
- `invalid`: the scan could not be parsed or no item mapping exists

### `GET /api/v1/inventory/snapshots`

List daily snapshot runs. Limited inventory-read roles receive only snapshots that still contain visible lines after scope filtering.

### `POST /api/v1/inventory/snapshots/run`

Create a snapshot immediately from current balance projections. This is the current Phase 3 way to verify snapshot generation before scheduled automation is added.

### `GET /api/v1/inventory/snapshots/{snapshot_id}`

Return snapshot metadata and balance records.

### `GET /api/v1/inventory/point-in-time-balance`

Reconstruct balance at a timestamp using snapshot + ledger replay.

Required query params:

- `as_of`

The current implementation replays all visible scoped balances at the requested timestamp.

## 9. Customer And Order APIs

### `GET /api/v1/customers`

Return masked customer summaries for the authenticated order workspace.

For limited order-read roles, the response is narrowed to customers attached to records inside the actor's permitted order scope.

Fields:

- `id`
- `customer_number`
- `display_name`
- `company_name`
- `email_masked`
- `phone_masked`
- `notes`
- `created_at`

### `POST /api/v1/customers`

Create customer profile. Sensitive fields are encrypted and masked in standard reads.

Request:

```json
{
  "display_name": "Alex Morgan",
  "company_name": "North Pier Events",
  "email": "alex@customer.local",
  "phone": "555-0100",
  "notes": "Prefers morning pickup"
}
```

### `GET /api/v1/orders`

List orders with operational state, payment status, schedule context, and latest ticket status.

Scope notes:

- `operations_manager` receives only `awaiting_payment`, `paid`, `ticketed`, `fulfilled`, and `cancelled` orders.
- `warehouse_clerk` receives only `paid`, `ticketed`, and `fulfilled` orders.
- full-scope roles continue to receive the complete authorized collection.

### `POST /api/v1/orders`

Create order in `awaiting_payment` state.

Request:

```json
{
  "customer_id": "cust_001",
  "scheduled_start_at": "2026-04-03T09:00:00Z",
  "scheduled_end_at": "2026-04-10T09:00:00Z",
  "lines": [
    {
      "item_id": "item_123",
      "quantity": 2
    }
  ],
  "notes": "Handle with care"
}
```

Response includes:

- masked customer summary
- persisted pricing snapshot lines using current item `daily_rate_minor`
- policy reminders
- initial timeline event
- empty refund list and no ticket yet

### `GET /api/v1/orders/{order_id}`

Return full order detail, pricing snapshot, timeline, latest fulfillment ticket, and refund history.

Out-of-scope limited-role reads return `404` so hidden records cannot be enumerated by detail lookup.

### `POST /api/v1/orders/{order_id}/price-preview`

Recalculate fees and taxes from the current stored line rates without changing order state.

### `POST /api/v1/orders/{order_id}/mark-paid`

Advance order state from `awaiting_payment` to `paid` and set `payment_status` to `paid`.

### `POST /api/v1/orders/{order_id}/ticket`

Create a ready fulfillment ticket by allocating live `in_stock` balances across bins.

If allocation cannot satisfy requested quantity, return `409` with `INSUFFICIENT_STOCK`.

### `POST /api/v1/orders/{order_id}/fulfill`

Finalize fulfillment by issuing each planned allocation through the inventory ledger using reason code `ISSUE`.

### `POST /api/v1/orders/{order_id}/reschedule`

Request:

```json
{
  "new_start_at": "2026-04-05T09:00:00Z",
  "new_end_at": "2026-04-12T09:00:00Z",
  "reason": "Customer request"
}
```

If within 24 hours of scheduled start time, return `409` with `RESCHEDULE_WINDOW_CLOSED`.

Successful reschedules also write a fresh pricing snapshot for the updated rental duration.

### `POST /api/v1/orders/{order_id}/cancel`

Request:

```json
{
  "reason": "Customer no longer needs the rental"
}
```

Response includes calculated cancellation fee outcome:

```json
{
  "data": {
    "order_id": "ord_123",
    "status": "cancelled",
    "cancellation_fee": {
      "amount_minor": 5000,
      "currency": "USD"
    },
    "refundable_balance": {
      "amount_minor": 45000,
      "currency": "USD"
    },
    "policy_applied": {
      "tax_rate_percent": 8,
      "reschedule_cutoff_hours": 24,
      "cancellation_free_window_minutes": 15,
      "cancellation_fee_percent": 10,
      "cancellation_fee_cap_minor": 5000
    }
  },
  "meta": {
    "correlation_id": "req_123",
    "timestamp": "2026-03-28T12:00:00Z"
  }
}
```

### `POST /api/v1/orders/{order_id}/refund`

Create an approved refund request for a paid or cancelled-paid order.

When the acting role is a limited customer-service refund actor, the target order must have been created by that same agent.

Request:

```json
{
  "amount_minor": 15000,
  "reason": "Approved cancellation reversal"
}
```

If `amount_minor` is omitted, the backend refunds the remaining refundable balance.

### `POST /api/v1/orders/{order_id}/reveal-contact`

Reveal protected customer contact fields for an order after permission validation. Requires `privacy.read_unmasked`, bearer token, CSRF header, nonce, timestamp, request signature, and a non-empty business reason.

Request:

```json
{
  "reason": "Customer requested direct delivery confirmation"
}
```

The reveal action emits a privacy-access log entry and returns unmasked `email` / `phone` values when available.

### `GET /api/v1/orders/{order_id}/timeline`

Return immutable operation timeline.

Each entry includes:

- `id`
- `event_type`
- `summary`
- `actor_display_name`
- `created_at`
- `metadata`

## 10. Billing APIs

### `GET /api/v1/billing/schedules`

List billing schedules with linked customer and order summary fields.

### `POST /api/v1/billing/schedules`

Create schedule for recurring or one-time billing.

Core request fields:

```json
{
  "customer_id": "cust_001",
  "order_id": "ord_123",
  "schedule_type": "monthly",
  "next_generation_at": "2026-05-01T00:05:00Z",
  "amount_minor": 19440,
  "billing_terms": {
    "due_in_days": 7,
    "grace_period_days": 5,
    "late_fee_rate_bps": 150,
    "late_fee_minimum_minor": 500
  }
}
```

Behavior:

- schedule creation is allowed only for paid, ticketed, or fulfilled orders
- one active schedule is allowed per order
- if `amount_minor` is omitted, the backend uses the linked order total

### `POST /api/v1/billing/generation-runs`

Manually trigger a billing run.

Request:

```json
{
  "run_type": "monthly",
  "as_of": "2026-05-01T00:05:00Z",
  "note": "Month-open generation"
}
```

Supported `run_type` values:

- `monthly`
- `penalty`

### `GET /api/v1/billing/generation-runs`

List monthly and penalty generation runs.

### `GET /api/v1/bills`

List bills with aging, balance, and customer/order linkage.

Scope notes:

- `operations_manager` receives only bills linked to orders inside the operational order scope.
- `customer_service_agent` receives only bills tied to customers or orders the current agent created.
- `billing_specialist`, `auditor`, and `administrator` retain full authorized billing visibility.

Common filters:

- `bill_type`
- `status`
- `customer_id`
- `order_id`
- `q`
- `page`
- `page_size`
- `sort_by`
- `sort_order`

Supported sort keys currently include `created_at`, `due_at`, `customer_name`, `total_minor`, and `balance_minor`.

### `POST /api/v1/bills`

Create an operator-authored direct bill.

Request:

```json
{
  "customer_id": "cust_001",
  "order_id": "ord_123",
  "bill_type": "supplemental",
  "amount_minor": 2500,
  "due_at": "2026-05-05T00:00:00Z",
  "description": "On-site setup surcharge"
}
```

Rules:

- only `initial` and `supplemental` bill types are accepted through this direct-create flow
- linked orders must belong to the selected customer
- amount must be positive

### `GET /api/v1/bills/{bill_id}`

Return bill header, line items, balance, generation provenance, invoice record, and waiver receipt record.

Out-of-scope limited-role reads return `404`.

### `POST /api/v1/bills/{bill_id}/issue`

Mark bill as issued and create an invoice record.

### `POST /api/v1/bills/{bill_id}/waive`

Waive remaining balance with required reason and create a waiver receipt record.

Request:

```json
{
  "reason": "Approved internal write-off"
}
```

### `GET /api/v1/receipts/{receipt_id}`

Return receipt detail.

For limited customer-service reads, the backend resolves the receipt back to its linked bill or payment allocation set before applying scope checks.

Current receipt types:

- `waiver`
- `payment`

### `GET /api/v1/invoices/{invoice_id}`

Return invoice document detail.

For limited customer-service reads, the backend resolves the invoice back to its bill before applying scope checks.

## 11. Payment And Reconciliation APIs

### `POST /api/v1/payments/offline-postings`

Record a cash, check, or card payment.

Request:

```json
{
  "customer_id": "cust_001",
  "bill_ids": ["bill_001"],
  "payment_method": "cash",
  "amount": {
    "amount_minor": 15000,
    "currency": "USD"
  },
  "payment_reference": "CASH-20260401-001",
  "posted_at": "2026-04-01T10:00:00Z",
  "notes": "Front desk payment"
}
```

Behavior:

- payment references are globally unique
- postings allocate immediately across the supplied bills
- successful postings create payment receipts and fund ledger entries
- if the reference already exists, return duplicate outcome without double-posting

### `GET /api/v1/payments/offline-postings`

List payment postings with receipt number and allocation summaries.

Common filters:

- `status`
- `payment_method`
- `source`
- `customer_id`
- `q`
- `page`
- `page_size`
- `sort_by`
- `sort_order`

### `POST /api/v1/payments/wechat/statement-imports`

Register a structured WeChat statement batch for reconciliation.

Request:

```json
{
  "statement_label": "WeChat April batch",
  "parser_profile": "wechat-standard",
  "rows": [
    {
      "payment_reference": "WX-20260401-888",
      "amount_minor": 19440,
      "currency": "USD",
      "posted_at": "2026-04-01T10:00:00Z",
      "raw_description": "April receipt"
    }
  ]
}
```

Response returns import run ID and row counts.

### `GET /api/v1/payments/wechat/statement-imports`

List known statement imports and row counts.

### `POST /api/v1/payments/wechat/notifications`

Ingest a matched local WeChat notification payload as a real payment posting.

Request:

```json
{
  "customer_id": "cust_001",
  "bill_ids": ["bill_001"],
  "amount": {
    "amount_minor": 19440,
    "currency": "USD"
  },
  "payment_reference": "WX-20260401-888",
  "posted_at": "2026-04-01T10:00:00Z",
  "transaction_id": "wechat-txn-001",
  "notes": "Matched local notification"
}
```

Behavior:

- validate payload shape according to local adapter rules
- require a non-empty `transaction_id`
- post directly only when the operator has already supplied customer and bill linkage
- return duplicate outcome without double-posting if already processed

Duplicate response example:

```json
{
  "data": {
    "result": "duplicate_reference",
    "payment_reference": "WX-20260401-888",
    "existing_posting_id": "pay_123"
  },
  "meta": {
    "correlation_id": "req_123",
    "timestamp": "2026-03-28T12:00:00Z"
  }
}
```

### `GET /api/v1/payments/reconciliation-runs`

List statement and notification reconciliation runs.

### `POST /api/v1/payments/reconciliation-runs`

Trigger reconciliation for a given import batch or date window.

Request:

```json
{
  "statement_import_id": "stmt_123"
}
```

### `GET /api/v1/payments/reconciliation-runs/{run_id}`

Return matched, unmatched, duplicate, and exception records.

### `GET /api/v1/payments/fund-ledger`

Return recent fund ledger entries created by payment posting and reconciliation-related accounting activity.

List endpoints in this module also accept `page`, `page_size`, `sort_by`, `sort_order`, `q`, and entity-specific filters such as `entry_type` or `status`.

## 12. Operations And Training APIs

### `GET /api/v1/operations/announcements`

List announcements visible to the current user, including role, tag, persona, and publication-window targeting metadata.

Supports `q`, `status`, `page`, `page_size`, `sort_by`, and `sort_order`.

### `POST /api/v1/operations/announcements`

Create announcement with visibility rules.

Request:

```json
{
  "title": "Warehouse Safety Reminder",
  "body": "Use bin verification before issuing stock.",
  "target_roles": ["warehouse_clerk"],
  "target_tag_ids": ["tag_seed_high_priority"],
  "target_persona_ids": ["persona_seed_dispatch"],
  "starts_at": "2026-04-01T10:00:00Z",
  "ends_at": "2026-04-08T10:00:00Z"
}
```

### `GET /api/v1/operations/tags`

List reusable operations audience tags.

### `POST /api/v1/operations/tags`

Create a reusable operations audience tag.

### `GET /api/v1/operations/personas`

List reusable operations personas.

### `POST /api/v1/operations/personas`

Create a reusable operations persona.

### `GET /api/v1/operations/campaigns`

Supports `q`, `status`, `page`, `page_size`, `sort_by`, and `sort_order`.

### `POST /api/v1/operations/campaigns`

Create targeted campaign.

### `GET /api/v1/operations/questions`

Supports `q`, `status`, `page`, `page_size`, `sort_by`, and `sort_order`.

### `POST /api/v1/operations/questions`

Manage question bank.

### `GET /api/v1/operations/test-papers`

Supports `q`, `status`, `page`, `page_size`, `sort_by`, and `sort_order`.

### `POST /api/v1/operations/test-papers`

Create test paper from question bank.

### `GET /api/v1/operations/profile-completeness`

Return profile completeness score, missing required fields, and prompt state.

## 13. Feature Flag APIs

### `GET /api/v1/flags`

List flags and rollout status.

Supports `q`, `status`, `page`, `page_size`, `sort_by`, and `sort_order`.

### `POST /api/v1/flags`

Create flag.

Core request fields:

```json
{
  "flag_key": "inventory-new-move-dialog",
  "label": "Inventory New Move Dialog",
  "description": "Enable redesigned move workflow",
  "rollout_percent": 50,
  "allowed_roles": ["warehouse_clerk"]
}
```

### `POST /api/v1/flags/{flag_id}/activate`

Activate flag.

### `POST /api/v1/flags/{flag_id}/pause`

Pause flag.

### `POST /api/v1/flags/{flag_id}/rollback`

Fast rollback while preserving change history.

### `POST /api/v1/flags/{flag_id}/archive`

Archive flag.

### `GET /api/v1/flags/evaluations`

Return current-user runtime feature-flag decisions, including rollout bucket, role checks, and enabled/disabled reason.

### `GET /api/v1/experiments`

List experiment definitions and their variants.

Supports `q`, `status`, `page`, `page_size`, `sort_by`, and `sort_order`.

### `POST /api/v1/experiments`

Create an experiment definition.

Core request fields:

```json
{
  "experiment_key": "ops-banner-layout",
  "label": "Operations Banner Layout",
  "flag_id": "flag_seed_1",
  "variants": [
    { "key": "control", "label": "Control", "allocation_percent": 50 },
    { "key": "dense", "label": "Dense banner", "allocation_percent": 50 }
  ]
}
```

### `GET /api/v1/experiments/evaluations`

Return current-user runtime experiment assignments. Active experiments use deterministic bucketing and persist the chosen variant in `experiment_assignments`.

## 14. Audit And Monitoring APIs

### `GET /api/v1/audit/logs`

Search recent audit logs.

Common filters:

- `actor_id`
- `action`
- `resource_type`
- `resource_id`
- `from`
- `to`
- `correlation_id`
- `q`
- `page`
- `page_size`
- `sort_by`
- `sort_order`

### `GET /api/v1/audit/privacy-access`

Search recent privacy-access entries created by protected reveal actions.

Common filters:

- `field_group`
- `resource_type`
- `resource_id`
- `q`
- `page`
- `page_size`
- `sort_by`
- `sort_order`

### `GET /api/v1/jobs/status`

Return the next scheduled inventory snapshot / monthly billing / penalty evaluation times plus recent worker-tracked job runs.

### `GET /api/v1/monitoring/rollups`

Return monitoring rollups derived from recorded request metrics.

Each rollup now includes `context_samples`, a bounded list of request samples with:

- `correlation_id`
- `actor_id`
- `session_id`
- `method`
- `path`
- `status_code`
- `created_at`

Supports `page`, `page_size`, `sort_by`, and `sort_order`.

### `POST /api/v1/monitoring/rollups`

Generate a new rollup for the latest hour of request metrics.

## 15. Data Cleansing APIs

### `POST /api/v1/data-cleansing/runs`

Start normalization pipeline from structured environment rows.

Core request fields:

```json
{
  "label": "Warehouse climate batch",
  "mapping_profile_id": "mapping_profile_seed_1",
  "source_timezone": "America/Chicago",
  "rows": [
    {
      "site_name": "Main Warehouse",
      "observed_local": "2026-04-01T10:00:00",
      "temp_f": 71.6,
      "humidity_pct": 55,
      "wind_mph": 4.5,
      "rain_in": 0.02
    }
  ]
}
```

`GET /api/v1/data-cleansing/runs` continues to return `{ runs, records }`, and now accepts prefixed query parameters such as `run_page`, `run_status`, `record_page`, `record_status`, and matching sort/search fields for each collection independently.

### `GET /api/v1/data-cleansing/runs`

Return cleansing runs and recent normalized records.

### `GET /api/v1/data-cleansing/mapping-profiles`

Return the backend-backed mapping profiles available to the cleansing workspace.

### `POST /api/v1/data-cleansing/mapping-profiles`

Create a mapping profile with source timezone, unit policy, field mapping, and missing-value strategy.

### `GET /api/v1/system/readiness`

Return backup, restore, checklist, and security-review asset paths plus the canonical regression commands used during release verification.

Note: the repo-level `run_tests.sh` wrapper executes the same verification flow locally without requiring developers to memorize the underlying pnpm and Playwright commands.

Normalized record example:

```json
{
  "source_recorded_at": "2026-03-28T03:00:00",
  "recorded_at": "2026-03-28T08:00:00Z",
  "warehouse_name": "Main Warehouse",
  "temperature_c": 22.4,
  "humidity_pct": 41.2,
  "wind_speed_mps": 1.5,
  "precipitation_mm": 0.0,
  "quality_tags": ["unit_converted", "timezone_aligned"],
  "quality_details": [
    {
      "code": "unit_converted",
      "severity": "info",
      "field": "temperature",
      "message": "Converted source units to canonical Celsius, meters per second, and millimeters."
    }
  ]
}
```

## 16. Versioning And Compatibility

- All breaking API changes require a new versioned path segment.
- Non-breaking additions may append optional fields.
- Timeline, ledger, audit, and billing provenance fields should be treated as stable once published.

## 17. Implementation Notes

- Keep DTOs explicit; do not expose raw database rows.
- Use server-side enums for all state-machine values.
- Require reason fields for waive, refund, cancellation, and high-risk administrative actions.
- Ensure serializers apply masking before API output.
- Emit audit events from application services, not controllers, so job-triggered actions are also covered.

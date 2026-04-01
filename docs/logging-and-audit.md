# LeaseOps Logging And Audit Strategy

## 1. Objectives

- support operational debugging without leaking sensitive data
- provide immutable accountability for business and security actions
- preserve protected-data access history
- support local monitoring and batch-run diagnostics

## 2. Log Categories

### 2.1 Application Logs

Used for runtime diagnostics and service operations.

Current implementation note:

- request-completion logs are emitted as structured JSON from the Koa app wrapper
- audit, privacy, and job persistence helpers also emit matching structured JSON events
- log payloads are recursively sanitized before emission

Required fields:

- `timestamp`
- `level`
- `service`
- `module`
- `action`
- `correlation_id`
- `actor_id` when available
- `resource_type` and `resource_id` when available
- `outcome`
- `error_code` when relevant

### 2.2 Audit Logs

Used for business and security accountability.

Required fields:

- `event_id`
- `event_type`
- `actor_id`
- `actor_roles`
- `action`
- `resource_type`
- `resource_id`
- `summary`
- `metadata_json`
- `correlation_id`
- `created_at`

### 2.3 Privacy Access Logs

Used when protected fields are revealed.

Required fields:

- `actor_id`
- `resource_type`
- `resource_id`
- `field_group`
- `reason`
- `correlation_id`
- `created_at`

### 2.4 Job Run Logs

Used for snapshot, billing, penalty, reconciliation, and data-cleansing runs.

Required fields:

- `job_name`
- `run_id`
- `status`
- `started_at`
- `finished_at`
- `records_processed`
- `records_failed`
- `error_code`
- `correlation_id`

## 3. Event Taxonomy

Recommended audit event families:

- `auth.login.succeeded`
- `auth.login.failed`
- `auth.lockout.applied`
- `auth.session.revoked`
- `inventory.move.created`
- `inventory.snapshot.completed`
- `order.created`
- `order.rescheduled`
- `order.cancelled`
- `order.refund.requested`
- `billing.run.completed`
- `bill.issued`
- `bill.waived`
- `payment.posted`
- `payment.duplicate_detected`
- `payment.reconciliation.completed`
- `operations.announcement.published`
- `training.test_paper.created`
- `flag.changed`
- `privacy.protected_read`
- `data_cleansing.run.completed`

## 4. Redaction Rules

Never log:

- plaintext passwords
- password reset tokens
- TOTP secrets
- raw JWTs or refresh tokens
- request signatures, CSRF tokens, recovery codes, or nonce values when raw replay material is unnecessary
- full government ID values
- full unmasked payment references when partial display is sufficient

Log only masked or truncated forms for:

- email
- phone
- government ID
- payment reference
- customer legal identity fields

Current sanitizer behavior:

- fields containing `password`, `secret`, `token`, `signature`, `authorization`, `cookie`, `otp`, or `recovery` are fully redacted
- direct email and phone fields are masked before emission
- nested metadata objects follow the same rules recursively

## 5. Emission Rules

- application services emit audit events after successful domain actions
- blocked state transitions emit application logs and may emit security audit events when appropriate
- protected-field reveal actions always emit privacy logs even if the underlying record read was already audited
- background jobs emit both job logs and audit events for material domain outcomes

## 6. Correlation Rules

- every request gets a correlation ID
- downstream logs, audit events, and job continuation records reuse the same correlation ID when linked
- imported rows should carry import run ID plus correlation ID for traceability
- request metrics persist `correlation_id`, `actor_id`, and `session_id` so monitoring rollups can link back to accountable request context
- monitoring rollups retain bounded request-context samples instead of only anonymous aggregates

## 7. Retention Guidance

- audit logs and privacy access logs should have longer retention than generic application logs
- job-run details should retain enough history to explain billing, snapshots, and imports during audits
- rotation policy must not break financial or privacy accountability requirements

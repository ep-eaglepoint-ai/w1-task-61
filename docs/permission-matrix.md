# LeaseOps Permission Matrix

## 1. Model

Permissions are action-level capabilities. Roles are bundles of capabilities. APIs must check capabilities directly and never rely only on frontend visibility rules.

## 2. Capability Groups

- `users.read`
- `users.manage`
- `roles.manage`
- `sessions.read`
- `sessions.revoke`
- `inventory.read`
- `inventory.move`
- `inventory.history.read`
- `inventory.snapshot.read`
- `orders.read`
- `orders.create`
- `orders.edit`
- `orders.reschedule`
- `orders.cancel`
- `orders.refund`
- `orders.fulfill`
- `billing.read`
- `billing.generate`
- `billing.issue`
- `billing.waive`
- `payments.post`
- `payments.reconcile`
- `payments.import_wechat`
- `receipts.read`
- `operations.publish`
- `operations.manage_targeting`
- `training.manage`
- `training.read`
- `flags.manage`
- `audit.read`
- `privacy.read_masked`
- `privacy.read_unmasked`
- `monitoring.read`
- `data_cleansing.manage`

## 3. Role Matrix

| Capability | Administrator | Operations Manager | Warehouse Clerk | Billing Specialist | Customer Service Agent | Auditor |
| --- | --- | --- | --- | --- | --- | --- |
| `users.read` | yes | no | no | no | no | no |
| `users.manage` | yes | no | no | no | no | no |
| `roles.manage` | yes | no | no | no | no | no |
| `sessions.read` | yes | no | no | no | no | no |
| `sessions.revoke` | yes | no | no | no | no | no |
| `inventory.read` | yes | yes | yes | limited | limited | yes |
| `inventory.move` | no | no | yes | no | no | no |
| `inventory.history.read` | yes | yes | yes | limited | limited | yes |
| `inventory.snapshot.read` | yes | yes | yes | limited | limited | yes |
| `orders.read` | yes | limited | limited | yes | yes | yes |
| `orders.create` | no | no | no | no | yes | no |
| `orders.edit` | no | no | no | no | yes | no |
| `orders.reschedule` | no | no | no | no | yes | no |
| `orders.cancel` | no | no | no | no | yes | no |
| `orders.refund` | no | no | no | yes | limited | no |
| `orders.fulfill` | no | no | yes | no | no | no |
| `billing.read` | yes | limited | no | yes | limited | yes |
| `billing.generate` | yes | no | no | yes | no | no |
| `billing.issue` | yes | no | no | yes | no | no |
| `billing.waive` | yes | no | no | yes | no | no |
| `payments.post` | yes | no | no | yes | no | no |
| `payments.reconcile` | yes | no | no | yes | no | yes |
| `payments.import_wechat` | yes | no | no | yes | no | no |
| `receipts.read` | yes | no | no | yes | limited | yes |
| `operations.publish` | yes | yes | no | no | no | no |
| `operations.manage_targeting` | yes | yes | no | no | no | no |
| `training.manage` | yes | yes | no | no | no | no |
| `training.read` | yes | yes | yes | yes | yes | yes |
| `flags.manage` | yes | no | no | no | no | no |
| `audit.read` | yes | limited | no | limited | no | yes |
| `privacy.read_masked` | yes | yes | limited | yes | yes | yes |
| `privacy.read_unmasked` | yes | no | no | limited | no | yes |
| `monitoring.read` | yes | yes | no | yes | no | yes |
| `data_cleansing.manage` | yes | yes | no | no | no | yes |

## 4. Boundary Notes

- `limited` means role access is constrained to relevant business scope and masked views.
- `/api/v1/auth/sessions` is self-scope for any authenticated user; `sessions.read` remains the administrator capability for cross-user session inventory.
- `orders.read` for `operations_manager` is limited to operational orders in `awaiting_payment`, `paid`, `ticketed`, `fulfilled`, or `cancelled` state, plus the customers attached to those orders.
- `orders.read` for `warehouse_clerk` is limited to fulfillment-relevant orders in `paid`, `ticketed`, or `fulfilled` state, plus the customers attached to those orders.
- `inventory.read`, `inventory.history.read`, and `inventory.snapshot.read` for `billing_specialist` are limited to order-linked, non-stock inventory records that matter to billing follow-through.
- `inventory.read`, `inventory.history.read`, and `inventory.snapshot.read` for `customer_service_agent` are limited to order-linked, non-stock inventory records tied to orders the current agent created.
- `billing.read` for `operations_manager` is limited to bills linked to orders inside that operational order scope.
- `billing.read` and `receipts.read` for `customer_service_agent` are limited to bills, invoices, and receipts linked to customers or orders that the current agent created.
- `orders.refund` for `customer_service_agent` is limited to orders created by the current agent.
- Billing specialists may process refunds only when policy and settlement state allow it.
- Phase 6 payment receipts are created from successful postings; waiver receipts remain distinct billing records.
- Auditors may inspect protected data only under explicit `privacy.read_unmasked` policy and all such reads must be logged.
- Warehouse clerks can fulfill inventory-linked actions but cannot waive bills or reveal protected customer identifiers.

## 5. Protected Data Rules

- Default role behavior should favor masked output.
- Unmasked reads must require explicit capability and emit privacy access logs.
- APIs should separate base record read permission from protected-field reveal permission.

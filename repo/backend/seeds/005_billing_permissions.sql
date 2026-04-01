INSERT INTO permissions (permission_key, description) VALUES
  ('billing.read', 'View billing schedules, bills, and generation runs'),
  ('billing.generate', 'Create billing schedules and trigger generation or penalty runs'),
  ('billing.issue', 'Issue generated bills and invoice records'),
  ('billing.waive', 'Waive bill balances and create waiver receipts'),
  ('receipts.read', 'View invoice and receipt records')
ON DUPLICATE KEY UPDATE description = VALUES(description);

INSERT INTO role_permissions (role_id, permission_key) VALUES
  ('role_administrator', 'billing.read'),
  ('role_administrator', 'billing.generate'),
  ('role_administrator', 'billing.issue'),
  ('role_administrator', 'billing.waive'),
  ('role_administrator', 'receipts.read'),
  ('role_billing_specialist', 'billing.read'),
  ('role_billing_specialist', 'billing.generate'),
  ('role_billing_specialist', 'billing.issue'),
  ('role_billing_specialist', 'billing.waive'),
  ('role_billing_specialist', 'receipts.read'),
  ('role_customer_service_agent', 'billing.read'),
  ('role_customer_service_agent', 'receipts.read'),
  ('role_auditor', 'billing.read'),
  ('role_auditor', 'receipts.read')
ON DUPLICATE KEY UPDATE permission_key = VALUES(permission_key);

INSERT INTO customers (
  id,
  customer_number,
  display_name,
  company_name,
  email_encrypted,
  email_masked,
  phone_encrypted,
  phone_masked,
  notes,
  created_by
) VALUES (
  'customer_seed_default',
  'CUS-SEED-DEFAULT',
  'Harbor Facilities',
  'Harbor Facilities',
  NULL,
  'ha***@leaseops.local',
  NULL,
  '***-***-0105',
  'Seeded customer for local workflow verification.',
  'user_bootstrap_admin'
)
ON DUPLICATE KEY UPDATE display_name = VALUES(display_name), company_name = VALUES(company_name), notes = VALUES(notes);

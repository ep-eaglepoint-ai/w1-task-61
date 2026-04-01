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

INSERT INTO permissions (permission_key, description) VALUES
  ('payments.post', 'Post offline or matched notification payments'),
  ('payments.reconcile', 'Run reconciliation and inspect fund ledger entries'),
  ('payments.import_wechat', 'Register and inspect local WeChat statement imports')
ON DUPLICATE KEY UPDATE description = VALUES(description);

INSERT INTO role_permissions (role_id, permission_key) VALUES
  ('role_administrator', 'payments.post'),
  ('role_administrator', 'payments.reconcile'),
  ('role_administrator', 'payments.import_wechat'),
  ('role_billing_specialist', 'payments.post'),
  ('role_billing_specialist', 'payments.reconcile'),
  ('role_billing_specialist', 'payments.import_wechat'),
  ('role_auditor', 'payments.reconcile')
ON DUPLICATE KEY UPDATE permission_key = VALUES(permission_key);

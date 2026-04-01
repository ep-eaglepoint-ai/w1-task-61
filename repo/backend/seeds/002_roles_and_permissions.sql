INSERT INTO roles (id, name, description) VALUES
  ('role_administrator', 'administrator', 'Platform administrator'),
  ('role_operations_manager', 'operations_manager', 'Operations manager'),
  ('role_warehouse_clerk', 'warehouse_clerk', 'Warehouse clerk'),
  ('role_billing_specialist', 'billing_specialist', 'Billing specialist'),
  ('role_customer_service_agent', 'customer_service_agent', 'Customer service agent'),
  ('role_auditor', 'auditor', 'Auditor')
ON DUPLICATE KEY UPDATE description = VALUES(description);

INSERT INTO permissions (permission_key, description) VALUES
  ('users.read', 'Read user records'),
  ('users.manage', 'Manage users'),
  ('sessions.read', 'Read session records'),
  ('sessions.revoke', 'Revoke sessions'),
  ('auth.self.read', 'Read current identity'),
  ('inventory.read', 'Read inventory records'),
  ('orders.read', 'Read order records'),
  ('billing.read', 'Read billing records'),
  ('audit.read', 'Read audit records')
ON DUPLICATE KEY UPDATE description = VALUES(description);

INSERT INTO role_permissions (role_id, permission_key) VALUES
  ('role_administrator', 'users.read'),
  ('role_administrator', 'users.manage'),
  ('role_administrator', 'sessions.read'),
  ('role_administrator', 'sessions.revoke'),
  ('role_administrator', 'auth.self.read'),
  ('role_administrator', 'inventory.read'),
  ('role_administrator', 'orders.read'),
  ('role_administrator', 'billing.read'),
  ('role_administrator', 'audit.read')
ON DUPLICATE KEY UPDATE permission_key = VALUES(permission_key);

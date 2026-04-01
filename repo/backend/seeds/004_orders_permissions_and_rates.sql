INSERT INTO permissions (permission_key, description) VALUES
  ('orders.create', 'Create customer and order records'),
  ('orders.edit', 'Update order payment and ticket preparation state'),
  ('orders.reschedule', 'Reschedule eligible orders'),
  ('orders.cancel', 'Cancel eligible orders'),
  ('orders.refund', 'Refund paid orders'),
  ('orders.fulfill', 'Complete order fulfillment and issue linked inventory')
ON DUPLICATE KEY UPDATE description = VALUES(description);

INSERT INTO role_permissions (role_id, permission_key) VALUES
  ('role_administrator', 'orders.create'),
  ('role_administrator', 'orders.edit'),
  ('role_administrator', 'orders.reschedule'),
  ('role_administrator', 'orders.cancel'),
  ('role_administrator', 'orders.refund'),
  ('role_administrator', 'orders.fulfill'),
  ('role_customer_service_agent', 'orders.read'),
  ('role_customer_service_agent', 'orders.create'),
  ('role_customer_service_agent', 'orders.edit'),
  ('role_customer_service_agent', 'orders.reschedule'),
  ('role_customer_service_agent', 'orders.cancel'),
  ('role_billing_specialist', 'orders.read'),
  ('role_billing_specialist', 'orders.refund'),
  ('role_warehouse_clerk', 'orders.read'),
  ('role_warehouse_clerk', 'orders.fulfill'),
  ('role_operations_manager', 'orders.read'),
  ('role_auditor', 'orders.read'),
  ('role_customer_service_agent', 'inventory.read'),
  ('role_customer_service_agent', 'inventory.history.read'),
  ('role_customer_service_agent', 'inventory.snapshot.read'),
  ('role_billing_specialist', 'inventory.read'),
  ('role_billing_specialist', 'inventory.history.read'),
  ('role_billing_specialist', 'inventory.snapshot.read')
ON DUPLICATE KEY UPDATE permission_key = VALUES(permission_key);

UPDATE items
SET daily_rate_minor = CASE id
  WHEN 'item_portable_ac' THEN 4500
  WHEN 'item_dehumidifier' THEN 6200
  ELSE daily_rate_minor
END;

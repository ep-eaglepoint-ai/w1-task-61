INSERT INTO permissions (permission_key, description) VALUES
  ('inventory.move', 'Move inventory between bins and statuses'),
  ('inventory.history.read', 'Read inventory movement history'),
  ('inventory.snapshot.read', 'Read inventory snapshots')
ON DUPLICATE KEY UPDATE description = VALUES(description);

INSERT INTO role_permissions (role_id, permission_key) VALUES
  ('role_administrator', 'inventory.move'),
  ('role_administrator', 'inventory.history.read'),
  ('role_administrator', 'inventory.snapshot.read'),
  ('role_warehouse_clerk', 'inventory.read'),
  ('role_warehouse_clerk', 'inventory.move'),
  ('role_warehouse_clerk', 'inventory.history.read'),
  ('role_warehouse_clerk', 'inventory.snapshot.read'),
  ('role_operations_manager', 'inventory.read'),
  ('role_operations_manager', 'inventory.history.read'),
  ('role_auditor', 'inventory.read'),
  ('role_auditor', 'inventory.history.read'),
  ('role_auditor', 'inventory.snapshot.read')
ON DUPLICATE KEY UPDATE permission_key = VALUES(permission_key);

INSERT INTO warehouses (id, code, name) VALUES
  ('warehouse_main', 'WH-MAIN', 'Main Warehouse')
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT INTO zones (id, warehouse_id, code, name) VALUES
  ('zone_a', 'warehouse_main', 'ZONE-A', 'Zone A'),
  ('zone_b', 'warehouse_main', 'ZONE-B', 'Zone B')
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT INTO bins (id, zone_id, code, name) VALUES
  ('bin_a01', 'zone_a', 'BIN-A01', 'A01'),
  ('bin_a02', 'zone_a', 'BIN-A02', 'A02'),
  ('bin_b01', 'zone_b', 'BIN-B01', 'B01')
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT INTO items (id, sku, name, tracking_mode, unit_of_measure) VALUES
  ('item_portable_ac', 'RENT-AC-01', 'Portable Air Conditioner', 'standard', 'ea'),
  ('item_dehumidifier', 'RENT-DH-01', 'Industrial Dehumidifier', 'standard', 'ea')
ON DUPLICATE KEY UPDATE name = VALUES(name), tracking_mode = VALUES(tracking_mode), unit_of_measure = VALUES(unit_of_measure);

INSERT INTO reason_codes (id, code, description, category) VALUES
  ('reason_initial_load', 'INITIAL_LOAD', 'Initial inventory load', 'system'),
  ('reason_transfer', 'TRANSFER', 'Warehouse transfer', 'movement'),
  ('reason_issue', 'ISSUE', 'Issue to order or operation', 'movement'),
  ('reason_return', 'RETURN', 'Return to stock', 'movement'),
  ('reason_scrap', 'SCRAP', 'Scrap inventory', 'movement')
ON DUPLICATE KEY UPDATE description = VALUES(description), category = VALUES(category);

INSERT INTO inventory_ledger_entries (
  id,
  item_id,
  quantity,
  tracking_key,
  from_bin_id,
  from_status,
  to_bin_id,
  to_status,
  reason_code_id,
  reference_type,
  reference_id,
  performed_by,
  note
)
SELECT
  'ledger_initial_ac',
  'item_portable_ac',
  25,
  'default',
  NULL,
  NULL,
  'bin_a01',
  'in_stock',
  'reason_initial_load',
  'seed',
  'initial-load-ac',
  'user_bootstrap_admin',
  'Seeded opening balance'
WHERE NOT EXISTS (SELECT 1 FROM inventory_ledger_entries WHERE id = 'ledger_initial_ac');

INSERT INTO inventory_ledger_entries (
  id,
  item_id,
  quantity,
  tracking_key,
  from_bin_id,
  from_status,
  to_bin_id,
  to_status,
  reason_code_id,
  reference_type,
  reference_id,
  performed_by,
  note
)
SELECT
  'ledger_initial_dehumidifier',
  'item_dehumidifier',
  8,
  'default',
  NULL,
  NULL,
  'bin_a02',
  'in_stock',
  'reason_initial_load',
  'seed',
  'initial-load-dehumidifier',
  'user_bootstrap_admin',
  'Seeded opening balance'
WHERE NOT EXISTS (SELECT 1 FROM inventory_ledger_entries WHERE id = 'ledger_initial_dehumidifier');

INSERT INTO inventory_balance_projections (item_id, bin_id, status, tracking_key, quantity)
VALUES
  ('item_portable_ac', 'bin_a01', 'in_stock', 'default', 25),
  ('item_dehumidifier', 'bin_a02', 'in_stock', 'default', 8)
ON DUPLICATE KEY UPDATE quantity = VALUES(quantity);

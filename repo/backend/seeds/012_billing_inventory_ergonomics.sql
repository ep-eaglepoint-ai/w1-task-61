INSERT INTO item_scan_codes (id, item_id, scan_kind, scan_value, normalized_value, is_primary) VALUES
  ('scan_item_portable_ac_barcode', 'item_portable_ac', 'barcode', '0012345678905', '0012345678905', 1),
  ('scan_item_portable_ac_alias', 'item_portable_ac', 'barcode', 'AMB-LEASE-01', 'AMB-LEASE-01', 0),
  ('scan_item_dehumidifier_barcode', 'item_dehumidifier', 'barcode', '0012345678906', '0012345678906', 1),
  ('scan_item_dehumidifier_alias', 'item_dehumidifier', 'barcode', 'AMB-LEASE-01', 'AMB-LEASE-01', 0)
ON DUPLICATE KEY UPDATE
  scan_value = VALUES(scan_value),
  normalized_value = VALUES(normalized_value),
  is_primary = VALUES(is_primary);

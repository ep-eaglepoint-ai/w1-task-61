CREATE TABLE IF NOT EXISTS item_scan_codes (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  item_id VARCHAR(64) NOT NULL,
  scan_kind VARCHAR(32) NOT NULL,
  scan_value VARCHAR(160) NOT NULL,
  normalized_value VARCHAR(160) NOT NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_item_scan_codes_item FOREIGN KEY (item_id) REFERENCES items(id),
  INDEX idx_item_scan_codes_lookup (normalized_value, scan_kind),
  INDEX idx_item_scan_codes_item (item_id, is_primary)
);

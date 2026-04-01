CREATE TABLE IF NOT EXISTS warehouses (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  code VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(160) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS zones (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  warehouse_id VARCHAR(64) NOT NULL,
  code VARCHAR(64) NOT NULL,
  name VARCHAR(160) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_zones_warehouse_code (warehouse_id, code),
  CONSTRAINT fk_zones_warehouse FOREIGN KEY (warehouse_id) REFERENCES warehouses(id)
);

CREATE TABLE IF NOT EXISTS bins (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  zone_id VARCHAR(64) NOT NULL,
  code VARCHAR(64) NOT NULL,
  name VARCHAR(160) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_bins_zone_code (zone_id, code),
  CONSTRAINT fk_bins_zone FOREIGN KEY (zone_id) REFERENCES zones(id)
);

CREATE TABLE IF NOT EXISTS items (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  sku VARCHAR(120) NOT NULL UNIQUE,
  name VARCHAR(200) NOT NULL,
  tracking_mode VARCHAR(32) NOT NULL,
  unit_of_measure VARCHAR(32) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS reason_codes (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  code VARCHAR(64) NOT NULL UNIQUE,
  description VARCHAR(255) NOT NULL,
  category VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS inventory_ledger_entries (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  item_id VARCHAR(64) NOT NULL,
  quantity DECIMAL(12,2) NOT NULL,
  tracking_key VARCHAR(160) NOT NULL DEFAULT 'default',
  from_bin_id VARCHAR(64) NULL,
  from_status VARCHAR(32) NULL,
  to_bin_id VARCHAR(64) NULL,
  to_status VARCHAR(32) NULL,
  reason_code_id VARCHAR(64) NOT NULL,
  reference_type VARCHAR(64) NULL,
  reference_id VARCHAR(120) NULL,
  performed_by VARCHAR(64) NOT NULL,
  performed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  note VARCHAR(255) NULL,
  CONSTRAINT fk_inventory_ledger_item FOREIGN KEY (item_id) REFERENCES items(id),
  CONSTRAINT fk_inventory_ledger_reason FOREIGN KEY (reason_code_id) REFERENCES reason_codes(id),
  CONSTRAINT fk_inventory_ledger_from_bin FOREIGN KEY (from_bin_id) REFERENCES bins(id),
  CONSTRAINT fk_inventory_ledger_to_bin FOREIGN KEY (to_bin_id) REFERENCES bins(id),
  INDEX idx_inventory_ledger_item_time (item_id, performed_at),
  INDEX idx_inventory_ledger_from_bin (from_bin_id, from_status, performed_at),
  INDEX idx_inventory_ledger_to_bin (to_bin_id, to_status, performed_at)
);

CREATE TABLE IF NOT EXISTS inventory_balance_projections (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  item_id VARCHAR(64) NOT NULL,
  bin_id VARCHAR(64) NOT NULL,
  status VARCHAR(32) NOT NULL,
  tracking_key VARCHAR(160) NOT NULL DEFAULT 'default',
  quantity DECIMAL(12,2) NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_inventory_balance_projection (item_id, bin_id, status, tracking_key),
  CONSTRAINT fk_inventory_balance_item FOREIGN KEY (item_id) REFERENCES items(id),
  CONSTRAINT fk_inventory_balance_bin FOREIGN KEY (bin_id) REFERENCES bins(id)
);

CREATE TABLE IF NOT EXISTS inventory_snapshots (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  line_count INT UNSIGNED NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS inventory_snapshot_lines (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  snapshot_id VARCHAR(64) NOT NULL,
  item_id VARCHAR(64) NOT NULL,
  bin_id VARCHAR(64) NOT NULL,
  status VARCHAR(32) NOT NULL,
  tracking_key VARCHAR(160) NOT NULL DEFAULT 'default',
  quantity DECIMAL(12,2) NOT NULL,
  CONSTRAINT fk_inventory_snapshot_lines_snapshot FOREIGN KEY (snapshot_id) REFERENCES inventory_snapshots(id),
  CONSTRAINT fk_inventory_snapshot_lines_item FOREIGN KEY (item_id) REFERENCES items(id),
  CONSTRAINT fk_inventory_snapshot_lines_bin FOREIGN KEY (bin_id) REFERENCES bins(id),
  INDEX idx_inventory_snapshot_lookup (snapshot_id, item_id, bin_id, status)
);

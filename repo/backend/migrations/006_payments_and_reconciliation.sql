CREATE TABLE IF NOT EXISTS payment_postings (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  customer_id VARCHAR(64) NOT NULL,
  payment_method VARCHAR(32) NOT NULL,
  source VARCHAR(32) NOT NULL,
  payment_reference VARCHAR(128) NOT NULL,
  transaction_id VARCHAR(128) NULL,
  amount_minor INT UNSIGNED NOT NULL,
  currency_code CHAR(3) NOT NULL,
  status VARCHAR(32) NOT NULL,
  posted_at TIMESTAMP NOT NULL,
  notes VARCHAR(500) NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_payment_postings_customer FOREIGN KEY (customer_id) REFERENCES customers(id),
  UNIQUE KEY uq_payment_postings_reference (payment_reference),
  INDEX idx_payment_postings_time (posted_at)
);

CREATE TABLE IF NOT EXISTS payment_references (
  payment_reference VARCHAR(128) NOT NULL PRIMARY KEY,
  payment_posting_id VARCHAR(64) NOT NULL,
  source VARCHAR(32) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_payment_references_posting FOREIGN KEY (payment_posting_id) REFERENCES payment_postings(id)
);

CREATE TABLE IF NOT EXISTS payment_allocations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  payment_posting_id VARCHAR(64) NOT NULL,
  bill_id VARCHAR(64) NOT NULL,
  allocated_minor INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_payment_allocations_posting FOREIGN KEY (payment_posting_id) REFERENCES payment_postings(id),
  CONSTRAINT fk_payment_allocations_bill FOREIGN KEY (bill_id) REFERENCES bills(id),
  INDEX idx_payment_allocations_posting (payment_posting_id),
  INDEX idx_payment_allocations_bill (bill_id)
);

CREATE TABLE IF NOT EXISTS fund_ledger_entries (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  entry_type VARCHAR(64) NOT NULL,
  direction VARCHAR(16) NOT NULL,
  customer_id VARCHAR(64) NOT NULL,
  bill_id VARCHAR(64) NULL,
  payment_posting_id VARCHAR(64) NULL,
  amount_minor INT UNSIGNED NOT NULL,
  currency_code CHAR(3) NOT NULL,
  reference_text VARCHAR(255) NOT NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_fund_ledger_customer FOREIGN KEY (customer_id) REFERENCES customers(id),
  CONSTRAINT fk_fund_ledger_bill FOREIGN KEY (bill_id) REFERENCES bills(id),
  CONSTRAINT fk_fund_ledger_posting FOREIGN KEY (payment_posting_id) REFERENCES payment_postings(id),
  INDEX idx_fund_ledger_time (created_at),
  INDEX idx_fund_ledger_customer (customer_id, created_at)
);

CREATE TABLE IF NOT EXISTS wechat_statement_imports (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  statement_label VARCHAR(128) NOT NULL,
  parser_profile VARCHAR(64) NOT NULL,
  row_count INT UNSIGNED NOT NULL,
  valid_row_count INT UNSIGNED NOT NULL,
  invalid_row_count INT UNSIGNED NOT NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_wechat_statement_imports_time (created_at)
);

CREATE TABLE IF NOT EXISTS wechat_statement_rows (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  statement_import_id VARCHAR(64) NOT NULL,
  payment_reference VARCHAR(128) NOT NULL,
  amount_minor INT UNSIGNED NOT NULL,
  currency_code CHAR(3) NOT NULL,
  posted_at TIMESTAMP NOT NULL,
  raw_description VARCHAR(255) NULL,
  row_status VARCHAR(16) NOT NULL,
  invalid_reason VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_wechat_statement_rows_import FOREIGN KEY (statement_import_id) REFERENCES wechat_statement_imports(id),
  INDEX idx_wechat_statement_rows_import (statement_import_id),
  INDEX idx_wechat_statement_rows_reference (payment_reference)
);

CREATE TABLE IF NOT EXISTS reconciliation_runs (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  status VARCHAR(32) NOT NULL,
  statement_import_id VARCHAR(64) NULL,
  window_start_at TIMESTAMP NULL,
  window_end_at TIMESTAMP NULL,
  matched_count INT UNSIGNED NOT NULL DEFAULT 0,
  duplicate_count INT UNSIGNED NOT NULL DEFAULT 0,
  unmatched_internal_count INT UNSIGNED NOT NULL DEFAULT 0,
  unmatched_external_count INT UNSIGNED NOT NULL DEFAULT 0,
  invalid_record_count INT UNSIGNED NOT NULL DEFAULT 0,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_reconciliation_runs_import FOREIGN KEY (statement_import_id) REFERENCES wechat_statement_imports(id),
  INDEX idx_reconciliation_runs_time (created_at)
);

CREATE TABLE IF NOT EXISTS reconciliation_run_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  reconciliation_run_id VARCHAR(64) NOT NULL,
  outcome VARCHAR(32) NOT NULL,
  payment_reference VARCHAR(128) NOT NULL,
  amount_minor INT UNSIGNED NOT NULL,
  currency_code CHAR(3) NOT NULL,
  detail VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_reconciliation_run_items_run FOREIGN KEY (reconciliation_run_id) REFERENCES reconciliation_runs(id),
  INDEX idx_reconciliation_run_items_run (reconciliation_run_id)
);

ALTER TABLE receipts
  DROP FOREIGN KEY fk_receipts_bill;

ALTER TABLE receipts
  DROP INDEX bill_id;

ALTER TABLE receipts
  MODIFY COLUMN bill_id VARCHAR(64) NULL;

ALTER TABLE receipts
  ADD COLUMN payment_posting_id VARCHAR(64) NULL AFTER bill_id;

ALTER TABLE receipts
  ADD CONSTRAINT fk_receipts_bill FOREIGN KEY (bill_id) REFERENCES bills(id);

ALTER TABLE receipts
  ADD CONSTRAINT fk_receipts_payment_posting FOREIGN KEY (payment_posting_id) REFERENCES payment_postings(id);

ALTER TABLE receipts
  ADD INDEX idx_receipts_bill_type (bill_id, receipt_type),
  ADD INDEX idx_receipts_posting_type (payment_posting_id, receipt_type);

CREATE TABLE IF NOT EXISTS billing_schedules (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  customer_id VARCHAR(64) NOT NULL,
  order_id VARCHAR(64) NOT NULL,
  schedule_type VARCHAR(32) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  amount_minor INT UNSIGNED NOT NULL,
  currency_code CHAR(3) NOT NULL DEFAULT 'USD',
  next_generation_at TIMESTAMP NOT NULL,
  due_in_days INT UNSIGNED NOT NULL,
  grace_period_days INT UNSIGNED NOT NULL,
  late_fee_rate_bps INT UNSIGNED NOT NULL,
  late_fee_minimum_minor INT UNSIGNED NOT NULL,
  notes VARCHAR(500) NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_billing_schedules_customer FOREIGN KEY (customer_id) REFERENCES customers(id),
  CONSTRAINT fk_billing_schedules_order FOREIGN KEY (order_id) REFERENCES orders(id),
  INDEX idx_billing_schedules_due (status, next_generation_at),
  INDEX idx_billing_schedules_customer (customer_id, created_at)
);

CREATE TABLE IF NOT EXISTS bill_generation_runs (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  run_type VARCHAR(32) NOT NULL,
  status VARCHAR(32) NOT NULL,
  as_of TIMESTAMP NOT NULL,
  generated_bill_count INT UNSIGNED NOT NULL DEFAULT 0,
  affected_schedule_count INT UNSIGNED NOT NULL DEFAULT 0,
  note VARCHAR(255) NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_bill_generation_runs_time (run_type, created_at)
);

CREATE TABLE IF NOT EXISTS bills (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  bill_number VARCHAR(64) NOT NULL UNIQUE,
  schedule_id VARCHAR(64) NULL,
  customer_id VARCHAR(64) NOT NULL,
  order_id VARCHAR(64) NULL,
  bill_type VARCHAR(32) NOT NULL,
  status VARCHAR(32) NOT NULL,
  currency_code CHAR(3) NOT NULL DEFAULT 'USD',
  due_at TIMESTAMP NOT NULL,
  generated_at TIMESTAMP NOT NULL,
  issued_at TIMESTAMP NULL,
  closed_at TIMESTAMP NULL,
  waived_at TIMESTAMP NULL,
  subtotal_minor INT UNSIGNED NOT NULL DEFAULT 0,
  tax_minor INT UNSIGNED NOT NULL DEFAULT 0,
  penalty_minor INT UNSIGNED NOT NULL DEFAULT 0,
  total_minor INT UNSIGNED NOT NULL DEFAULT 0,
  amount_paid_minor INT UNSIGNED NOT NULL DEFAULT 0,
  amount_waived_minor INT UNSIGNED NOT NULL DEFAULT 0,
  balance_minor INT UNSIGNED NOT NULL DEFAULT 0,
  grace_period_days INT UNSIGNED NOT NULL DEFAULT 0,
  late_fee_rate_bps INT UNSIGNED NOT NULL DEFAULT 0,
  late_fee_minimum_minor INT UNSIGNED NOT NULL DEFAULT 0,
  source_bill_id VARCHAR(64) NULL,
  generation_run_id VARCHAR(64) NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_bills_schedule FOREIGN KEY (schedule_id) REFERENCES billing_schedules(id),
  CONSTRAINT fk_bills_customer FOREIGN KEY (customer_id) REFERENCES customers(id),
  CONSTRAINT fk_bills_order FOREIGN KEY (order_id) REFERENCES orders(id),
  CONSTRAINT fk_bills_source_bill FOREIGN KEY (source_bill_id) REFERENCES bills(id),
  CONSTRAINT fk_bills_generation_run FOREIGN KEY (generation_run_id) REFERENCES bill_generation_runs(id),
  INDEX idx_bills_status_due (status, due_at),
  INDEX idx_bills_customer_time (customer_id, created_at)
);

CREATE TABLE IF NOT EXISTS bill_lines (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  bill_id VARCHAR(64) NOT NULL,
  line_type VARCHAR(32) NOT NULL,
  description VARCHAR(255) NOT NULL,
  quantity INT UNSIGNED NOT NULL DEFAULT 1,
  unit_amount_minor INT UNSIGNED NOT NULL,
  line_total_minor INT NOT NULL,
  metadata_json JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_bill_lines_bill FOREIGN KEY (bill_id) REFERENCES bills(id),
  INDEX idx_bill_lines_bill (bill_id)
);

CREATE TABLE IF NOT EXISTS invoices (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  bill_id VARCHAR(64) NOT NULL UNIQUE,
  invoice_number VARCHAR(64) NOT NULL UNIQUE,
  status VARCHAR(32) NOT NULL,
  issued_at TIMESTAMP NOT NULL,
  total_minor INT UNSIGNED NOT NULL,
  currency_code CHAR(3) NOT NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_invoices_bill FOREIGN KEY (bill_id) REFERENCES bills(id)
);

CREATE TABLE IF NOT EXISTS receipts (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  bill_id VARCHAR(64) NOT NULL UNIQUE,
  receipt_number VARCHAR(64) NOT NULL UNIQUE,
  receipt_type VARCHAR(32) NOT NULL,
  issued_at TIMESTAMP NOT NULL,
  amount_minor INT UNSIGNED NOT NULL,
  currency_code CHAR(3) NOT NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_receipts_bill FOREIGN KEY (bill_id) REFERENCES bills(id)
);

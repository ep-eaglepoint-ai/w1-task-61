ALTER TABLE items
  ADD COLUMN daily_rate_minor INT UNSIGNED NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS customers (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  customer_number VARCHAR(64) NOT NULL UNIQUE,
  display_name VARCHAR(200) NOT NULL,
  company_name VARCHAR(200) NULL,
  email_encrypted TEXT NULL,
  email_masked VARCHAR(255) NULL,
  phone_encrypted TEXT NULL,
  phone_masked VARCHAR(64) NULL,
  notes VARCHAR(500) NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_customers_display_name (display_name)
);

CREATE TABLE IF NOT EXISTS orders (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  order_number VARCHAR(64) NOT NULL UNIQUE,
  customer_id VARCHAR(64) NOT NULL,
  status VARCHAR(32) NOT NULL,
  payment_status VARCHAR(32) NOT NULL DEFAULT 'unpaid',
  scheduled_start_at TIMESTAMP NOT NULL,
  scheduled_end_at TIMESTAMP NOT NULL,
  notes VARCHAR(500) NULL,
  currency_code CHAR(3) NOT NULL DEFAULT 'USD',
  subtotal_minor INT UNSIGNED NOT NULL DEFAULT 0,
  tax_minor INT UNSIGNED NOT NULL DEFAULT 0,
  total_minor INT UNSIGNED NOT NULL DEFAULT 0,
  paid_at TIMESTAMP NULL,
  fulfilled_at TIMESTAMP NULL,
  cancelled_at TIMESTAMP NULL,
  refunded_at TIMESTAMP NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES customers(id),
  INDEX idx_orders_status_schedule (status, scheduled_start_at),
  INDEX idx_orders_customer_time (customer_id, created_at)
);

CREATE TABLE IF NOT EXISTS order_lines (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL,
  item_id VARCHAR(64) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  unit_rate_minor INT UNSIGNED NOT NULL,
  rental_days INT UNSIGNED NOT NULL,
  line_total_minor INT UNSIGNED NOT NULL,
  description VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_order_lines_order FOREIGN KEY (order_id) REFERENCES orders(id),
  CONSTRAINT fk_order_lines_item FOREIGN KEY (item_id) REFERENCES items(id),
  INDEX idx_order_lines_order (order_id)
);

CREATE TABLE IF NOT EXISTS order_pricing_snapshots (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL,
  subtotal_minor INT UNSIGNED NOT NULL,
  tax_minor INT UNSIGNED NOT NULL,
  total_minor INT UNSIGNED NOT NULL,
  currency_code CHAR(3) NOT NULL,
  pricing_json JSON NOT NULL,
  policy_json JSON NOT NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_order_pricing_order FOREIGN KEY (order_id) REFERENCES orders(id),
  INDEX idx_order_pricing_order_time (order_id, created_at)
);

CREATE TABLE IF NOT EXISTS order_timeline (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL,
  event_type VARCHAR(64) NOT NULL,
  summary VARCHAR(255) NOT NULL,
  actor_id VARCHAR(64) NOT NULL,
  metadata_json JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_order_timeline_order FOREIGN KEY (order_id) REFERENCES orders(id),
  INDEX idx_order_timeline_lookup (order_id, created_at)
);

CREATE TABLE IF NOT EXISTS order_reschedules (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL,
  previous_start_at TIMESTAMP NOT NULL,
  previous_end_at TIMESTAMP NOT NULL,
  new_start_at TIMESTAMP NOT NULL,
  new_end_at TIMESTAMP NOT NULL,
  reason VARCHAR(255) NOT NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_order_reschedules_order FOREIGN KEY (order_id) REFERENCES orders(id),
  INDEX idx_order_reschedules_order_time (order_id, created_at)
);

CREATE TABLE IF NOT EXISTS order_cancellations (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL,
  cancellation_fee_minor INT UNSIGNED NOT NULL,
  currency_code CHAR(3) NOT NULL,
  reason VARCHAR(255) NOT NULL,
  policy_json JSON NOT NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_order_cancellations_order FOREIGN KEY (order_id) REFERENCES orders(id),
  INDEX idx_order_cancellations_order_time (order_id, created_at)
);

CREATE TABLE IF NOT EXISTS refund_requests (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL,
  amount_minor INT UNSIGNED NOT NULL,
  currency_code CHAR(3) NOT NULL,
  reason VARCHAR(255) NOT NULL,
  status VARCHAR(32) NOT NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_refund_requests_order FOREIGN KEY (order_id) REFERENCES orders(id),
  INDEX idx_refund_requests_order_time (order_id, created_at)
);

CREATE TABLE IF NOT EXISTS fulfillment_tickets (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL,
  ticket_number VARCHAR(64) NOT NULL UNIQUE,
  status VARCHAR(32) NOT NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ready_at TIMESTAMP NULL,
  issued_at TIMESTAMP NULL,
  closed_at TIMESTAMP NULL,
  voided_at TIMESTAMP NULL,
  CONSTRAINT fk_fulfillment_tickets_order FOREIGN KEY (order_id) REFERENCES orders(id),
  INDEX idx_fulfillment_tickets_order_time (order_id, created_at)
);

CREATE TABLE IF NOT EXISTS inventory_allocations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL,
  order_line_id BIGINT UNSIGNED NOT NULL,
  ticket_id VARCHAR(64) NOT NULL,
  item_id VARCHAR(64) NOT NULL,
  source_bin_id VARCHAR(64) NOT NULL,
  requested_quantity INT UNSIGNED NOT NULL,
  allocated_quantity INT UNSIGNED NOT NULL,
  status VARCHAR(32) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_inventory_allocations_order FOREIGN KEY (order_id) REFERENCES orders(id),
  CONSTRAINT fk_inventory_allocations_line FOREIGN KEY (order_line_id) REFERENCES order_lines(id),
  CONSTRAINT fk_inventory_allocations_ticket FOREIGN KEY (ticket_id) REFERENCES fulfillment_tickets(id),
  CONSTRAINT fk_inventory_allocations_item FOREIGN KEY (item_id) REFERENCES items(id),
  CONSTRAINT fk_inventory_allocations_bin FOREIGN KEY (source_bin_id) REFERENCES bins(id),
  INDEX idx_inventory_allocations_ticket (ticket_id),
  INDEX idx_inventory_allocations_order (order_id)
);

INSERT INTO orders (
  id,
  order_number,
  customer_id,
  status,
  payment_status,
  scheduled_start_at,
  scheduled_end_at,
  notes,
  currency_code,
  subtotal_minor,
  tax_minor,
  total_minor,
  paid_at,
  fulfilled_at,
  created_by
) VALUES (
  'order_seed_billing_ready',
  'ORD-SEED-BILLING',
  'customer_seed_default',
  'fulfilled',
  'paid',
  '2026-03-01 09:00:00',
  '2026-03-05 09:00:00',
  'Seeded fulfilled rental order for billing verification.',
  'USD',
  18000,
  1440,
  19440,
  '2026-03-01 08:00:00',
  '2026-03-05 18:00:00',
  'user_bootstrap_admin'
)
ON DUPLICATE KEY UPDATE status = VALUES(status), payment_status = VALUES(payment_status), subtotal_minor = VALUES(subtotal_minor), tax_minor = VALUES(tax_minor), total_minor = VALUES(total_minor);

INSERT INTO order_lines (
  order_id,
  item_id,
  quantity,
  unit_rate_minor,
  rental_days,
  line_total_minor,
  description
) VALUES (
  'order_seed_billing_ready',
  'item_portable_ac',
  1,
  4500,
  4,
  18000,
  'Seeded billing-ready rental charge'
)
ON DUPLICATE KEY UPDATE line_total_minor = VALUES(line_total_minor), rental_days = VALUES(rental_days);

INSERT INTO order_pricing_snapshots (
  id,
  order_id,
  subtotal_minor,
  tax_minor,
  total_minor,
  currency_code,
  pricing_json,
  policy_json,
  created_by
) VALUES (
  'pricing_seed_billing_ready',
  'order_seed_billing_ready',
  18000,
  1440,
  19440,
  'USD',
  JSON_ARRAY(JSON_OBJECT('item_id', 'item_portable_ac', 'item_name', 'Portable Air Conditioner', 'quantity', 1, 'unit_rate_minor', 4500, 'rental_days', 4, 'line_total_minor', 18000)),
  JSON_OBJECT('tax_rate_percent', 8, 'reschedule_cutoff_hours', 24, 'cancellation_free_window_minutes', 15, 'cancellation_fee_percent', 10, 'cancellation_fee_cap_minor', 5000),
  'user_bootstrap_admin'
)
ON DUPLICATE KEY UPDATE total_minor = VALUES(total_minor), pricing_json = VALUES(pricing_json), policy_json = VALUES(policy_json);

INSERT INTO order_timeline (id, order_id, event_type, summary, actor_id, metadata_json) VALUES
  ('timeline_seed_billing_created', 'order_seed_billing_ready', 'order.created', 'Created seeded billing-ready order.', 'user_bootstrap_admin', JSON_OBJECT('seed', true)),
  ('timeline_seed_billing_paid', 'order_seed_billing_ready', 'order.paid', 'Marked seeded billing-ready order as paid.', 'user_bootstrap_admin', JSON_OBJECT('seed', true)),
  ('timeline_seed_billing_fulfilled', 'order_seed_billing_ready', 'order.fulfilled', 'Fulfilled seeded billing-ready order.', 'user_bootstrap_admin', JSON_OBJECT('seed', true))
ON DUPLICATE KEY UPDATE summary = VALUES(summary);

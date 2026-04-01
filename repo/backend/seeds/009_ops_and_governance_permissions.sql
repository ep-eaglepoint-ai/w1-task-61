INSERT INTO permissions (permission_key, description) VALUES
  ('operations.publish', 'Create and publish announcements or campaigns'),
  ('operations.manage_targeting', 'Manage announcement and campaign role targeting'),
  ('training.manage', 'Manage question bank and test papers'),
  ('training.read', 'Read training content and profile prompts'),
  ('flags.manage', 'Manage feature flags and rollout state'),
  ('audit.read', 'Read audit logs and governance history'),
  ('monitoring.read', 'Read monitoring rollups and request metrics summaries'),
  ('data_cleansing.manage', 'Run and inspect data cleansing imports')
ON DUPLICATE KEY UPDATE description = VALUES(description);

INSERT INTO role_permissions (role_id, permission_key) VALUES
  ('role_administrator', 'operations.publish'),
  ('role_administrator', 'operations.manage_targeting'),
  ('role_administrator', 'training.manage'),
  ('role_administrator', 'training.read'),
  ('role_administrator', 'flags.manage'),
  ('role_administrator', 'audit.read'),
  ('role_administrator', 'monitoring.read'),
  ('role_administrator', 'data_cleansing.manage'),
  ('role_operations_manager', 'operations.publish'),
  ('role_operations_manager', 'operations.manage_targeting'),
  ('role_operations_manager', 'training.manage'),
  ('role_operations_manager', 'training.read'),
  ('role_operations_manager', 'monitoring.read'),
  ('role_billing_specialist', 'training.read'),
  ('role_customer_service_agent', 'training.read'),
  ('role_warehouse_clerk', 'training.read'),
  ('role_auditor', 'training.read'),
  ('role_auditor', 'audit.read'),
  ('role_auditor', 'monitoring.read'),
  ('role_auditor', 'data_cleansing.manage')
ON DUPLICATE KEY UPDATE permission_key = VALUES(permission_key);

INSERT INTO profile_completeness_rules (rule_key, label, message, weight) VALUES
  ('display_name', 'Display name present', 'Add a complete display name so announcements and audit trails show a readable actor label.', 40),
  ('email', 'Email present', 'Add a valid email address so billing notices and internal operations messages have a contact channel.', 40),
  ('mfa_enabled', 'MFA enabled', 'Enable MFA to meet the internal profile-hardening target for operational accounts.', 20)
ON DUPLICATE KEY UPDATE label = VALUES(label), message = VALUES(message), weight = VALUES(weight);

INSERT INTO announcements (id, title, body, status, target_roles_json, published_at, created_by)
VALUES (
  'announcement_seed_1',
  'Warehouse Transfer Cutoff Reminder',
  'Submit same-day transfer requests before 4:00 PM so inventory and dispatch queues stay aligned with fulfillment tickets.',
  'published',
  JSON_ARRAY('warehouse_clerk', 'customer_service_agent'),
  CURRENT_TIMESTAMP,
  'user_bootstrap_admin'
)
ON DUPLICATE KEY UPDATE title = VALUES(title), body = VALUES(body), status = VALUES(status);

INSERT INTO campaigns (id, name, summary, status, target_roles_json, starts_at, ends_at, created_by)
VALUES (
  'campaign_seed_1',
  'Month-End Readiness',
  'Coordinate month-end billing, warehouse issue checks, and customer hold follow-ups across operations roles.',
  'active',
  JSON_ARRAY('operations_manager', 'billing_specialist', 'customer_service_agent'),
  CURRENT_TIMESTAMP,
  NULL,
  'user_bootstrap_admin'
)
ON DUPLICATE KEY UPDATE name = VALUES(name), summary = VALUES(summary), status = VALUES(status);

INSERT INTO question_bank (id, category, prompt, answer, status, created_by)
VALUES (
  'question_seed_1',
  'billing',
  'What must happen before a generated bill becomes overdue?',
  'The due date plus the configured grace period must elapse while a balance still remains.',
  'active',
  'user_bootstrap_admin'
)
ON DUPLICATE KEY UPDATE prompt = VALUES(prompt), answer = VALUES(answer), status = VALUES(status);

INSERT INTO test_papers (id, title, status, target_roles_json, created_by)
VALUES (
  'paper_seed_1',
  'Month-End Billing Basics',
  'published',
  JSON_ARRAY('billing_specialist', 'customer_service_agent'),
  'user_bootstrap_admin'
)
ON DUPLICATE KEY UPDATE title = VALUES(title), status = VALUES(status);

INSERT INTO test_paper_items (test_paper_id, question_id, display_order)
VALUES ('paper_seed_1', 'question_seed_1', 1)
ON DUPLICATE KEY UPDATE display_order = VALUES(display_order);

INSERT INTO feature_flags (id, flag_key, label, description, status, rollout_percent, allowed_roles_json, created_by)
VALUES (
  'flag_seed_1',
  'phase7-ops-workspace',
  'Operations Workspace Exposure',
  'Controls visibility of the operations enablement workspace surfaces for live internal users.',
  'active',
  100,
  JSON_ARRAY('administrator', 'operations_manager'),
  'user_bootstrap_admin'
)
ON DUPLICATE KEY UPDATE label = VALUES(label), description = VALUES(description), status = VALUES(status), rollout_percent = VALUES(rollout_percent);

INSERT INTO feature_flag_history (id, feature_flag_id, action, snapshot_json, actor_id)
VALUES (
  'flag_history_seed_1',
  'flag_seed_1',
  'activate',
  JSON_OBJECT('status', 'active', 'rollout_percent', 100),
  'user_bootstrap_admin'
)
ON DUPLICATE KEY UPDATE action = VALUES(action), snapshot_json = VALUES(snapshot_json);

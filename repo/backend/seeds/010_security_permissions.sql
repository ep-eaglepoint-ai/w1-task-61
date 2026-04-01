INSERT INTO permissions (permission_key, description) VALUES
  ('privacy.read_unmasked', 'Reveal protected customer contact fields with a logged reason')
ON DUPLICATE KEY UPDATE description = VALUES(description);

INSERT INTO role_permissions (role_id, permission_key) VALUES
  ('role_administrator', 'privacy.read_unmasked'),
  ('role_auditor', 'privacy.read_unmasked')
ON DUPLICATE KEY UPDATE permission_key = VALUES(permission_key);

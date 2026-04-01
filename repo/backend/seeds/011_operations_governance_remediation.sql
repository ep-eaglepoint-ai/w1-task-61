INSERT INTO user_tags (id, name, created_by) VALUES
  ('tag_seed_high_priority', 'high-priority', 'user_bootstrap_admin'),
  ('tag_seed_night_shift', 'night-shift', 'user_bootstrap_admin')
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT INTO personas (id, name, description, created_by) VALUES
  ('persona_seed_dispatch', 'Dispatch Coordinator', 'Coordinates cross-warehouse exceptions and same-day dispatch escalations.', 'user_bootstrap_admin'),
  ('persona_seed_audit', 'Compliance Reviewer', 'Reviews release posture, data-quality exceptions, and audit evidence.', 'user_bootstrap_admin')
ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description);

UPDATE announcements
SET target_tags_json = JSON_ARRAY('tag_seed_high_priority'),
    target_personas_json = JSON_ARRAY('persona_seed_dispatch'),
    starts_at = CURRENT_TIMESTAMP,
    ends_at = DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 7 DAY)
WHERE id = 'announcement_seed_1';

UPDATE campaigns
SET target_tags_json = JSON_ARRAY('tag_seed_high_priority', 'tag_seed_night_shift'),
    target_personas_json = JSON_ARRAY('persona_seed_dispatch'),
    starts_at = CURRENT_TIMESTAMP,
    ends_at = DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 14 DAY)
WHERE id = 'campaign_seed_1';

INSERT INTO experiments (id, experiment_key, label, status, flag_id, created_by)
VALUES (
  'experiment_seed_ops_banner',
  'ops-banner-layout',
  'Operations Banner Layout',
  'active',
  'flag_seed_1',
  'user_bootstrap_admin'
)
ON DUPLICATE KEY UPDATE label = VALUES(label), status = VALUES(status), flag_id = VALUES(flag_id);

INSERT INTO experiment_variants (id, experiment_id, `key`, label, allocation_percent)
VALUES
  ('variant_seed_ops_banner_control', 'experiment_seed_ops_banner', 'control', 'Control banner', 50),
  ('variant_seed_ops_banner_dense', 'experiment_seed_ops_banner', 'dense', 'Dense operations banner', 50)
ON DUPLICATE KEY UPDATE label = VALUES(label), allocation_percent = VALUES(allocation_percent);

INSERT INTO environment_mapping_profiles (
  id,
  name,
  source_timezone,
  temperature_unit,
  wind_speed_unit,
  precipitation_unit,
  missing_value_strategy,
  field_mapping_json,
  created_by
) VALUES (
  'mapping_profile_seed_1',
  'NOAA import (imperial)',
  'America/Chicago',
  'f',
  'mph',
  'in',
  'fill_zero_precipitation',
  JSON_OBJECT(
    'warehouse_name', 'site_name',
    'recorded_at', 'observed_local',
    'temperature', 'temp_f',
    'humidity_pct', 'humidity_pct',
    'wind_speed', 'wind_mph',
    'precipitation', 'rain_in'
  ),
  'user_bootstrap_admin'
)
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  source_timezone = VALUES(source_timezone),
  temperature_unit = VALUES(temperature_unit),
  wind_speed_unit = VALUES(wind_speed_unit),
  precipitation_unit = VALUES(precipitation_unit),
  missing_value_strategy = VALUES(missing_value_strategy),
  field_mapping_json = VALUES(field_mapping_json);

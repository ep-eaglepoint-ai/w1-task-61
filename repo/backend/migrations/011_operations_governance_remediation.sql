ALTER TABLE announcements
  ADD COLUMN starts_at TIMESTAMP NULL AFTER published_at,
  ADD COLUMN ends_at TIMESTAMP NULL AFTER starts_at,
  ADD COLUMN target_tags_json JSON NULL AFTER target_roles_json,
  ADD COLUMN target_personas_json JSON NULL AFTER target_tags_json;

UPDATE announcements
SET target_tags_json = COALESCE(target_tags_json, JSON_ARRAY()),
    target_personas_json = COALESCE(target_personas_json, JSON_ARRAY())
WHERE target_tags_json IS NULL OR target_personas_json IS NULL;

ALTER TABLE campaigns
  ADD COLUMN target_tags_json JSON NULL AFTER target_roles_json,
  ADD COLUMN target_personas_json JSON NULL AFTER target_tags_json;

UPDATE campaigns
SET target_tags_json = COALESCE(target_tags_json, JSON_ARRAY()),
    target_personas_json = COALESCE(target_personas_json, JSON_ARRAY())
WHERE target_tags_json IS NULL OR target_personas_json IS NULL;

CREATE TABLE IF NOT EXISTS user_tags (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_tags_name (name)
);

CREATE TABLE IF NOT EXISTS personas (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  description TEXT NOT NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_personas_name (name)
);

CREATE TABLE IF NOT EXISTS experiments (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  experiment_key VARCHAR(120) NOT NULL UNIQUE,
  label VARCHAR(200) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'draft',
  flag_id VARCHAR(64) NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_experiments_flag FOREIGN KEY (flag_id) REFERENCES feature_flags(id),
  INDEX idx_experiments_status (status)
);

CREATE TABLE IF NOT EXISTS experiment_variants (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  experiment_id VARCHAR(64) NOT NULL,
  `key` VARCHAR(120) NOT NULL,
  label VARCHAR(160) NOT NULL,
  allocation_percent INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_experiment_variants_experiment FOREIGN KEY (experiment_id) REFERENCES experiments(id),
  UNIQUE KEY uniq_experiment_variant_key (experiment_id, `key`),
  INDEX idx_experiment_variants_experiment (experiment_id)
);

CREATE TABLE IF NOT EXISTS environment_mapping_profiles (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  name VARCHAR(160) NOT NULL UNIQUE,
  source_timezone VARCHAR(64) NOT NULL,
  temperature_unit VARCHAR(8) NOT NULL,
  wind_speed_unit VARCHAR(8) NOT NULL,
  precipitation_unit VARCHAR(8) NOT NULL,
  missing_value_strategy VARCHAR(64) NOT NULL,
  field_mapping_json JSON NOT NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_environment_mapping_profiles_name (name)
);

ALTER TABLE data_cleansing_runs
  ADD COLUMN mapping_profile_id VARCHAR(64) NULL AFTER label,
  ADD COLUMN source_timezone VARCHAR(64) NOT NULL DEFAULT 'UTC' AFTER mapping_profile_id,
  ADD CONSTRAINT fk_data_cleansing_runs_mapping_profile FOREIGN KEY (mapping_profile_id) REFERENCES environment_mapping_profiles(id);

ALTER TABLE environment_normalized_records
  ADD COLUMN source_recorded_at VARCHAR(64) NULL AFTER warehouse_name,
  MODIFY COLUMN temperature_c DECIMAL(8,2) NULL,
  MODIFY COLUMN humidity_pct DECIMAL(8,2) NULL,
  ADD COLUMN wind_speed_mps DECIMAL(8,2) NULL AFTER humidity_pct,
  ADD COLUMN precipitation_mm DECIMAL(8,2) NULL AFTER wind_speed_mps,
  ADD COLUMN quality_tags_json JSON NULL AFTER quality_tag,
  ADD COLUMN quality_details_json JSON NULL AFTER detail;

UPDATE environment_normalized_records
SET source_recorded_at = COALESCE(source_recorded_at, DATE_FORMAT(recorded_at, '%Y-%m-%dT%H:%i:%sZ')),
    quality_tags_json = COALESCE(quality_tags_json, JSON_ARRAY(quality_tag)),
    quality_details_json = COALESCE(
      quality_details_json,
      IF(
        detail IS NULL,
        JSON_ARRAY(),
        JSON_ARRAY(JSON_OBJECT('code', quality_tag, 'severity', IF(row_status = 'invalid', 'error', 'warning'), 'field', 'temperature', 'message', detail))
      )
    )
WHERE source_recorded_at IS NULL OR quality_tags_json IS NULL OR quality_details_json IS NULL;

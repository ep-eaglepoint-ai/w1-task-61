CREATE TABLE IF NOT EXISTS user_tag_assignments (
  user_id VARCHAR(64) NOT NULL,
  tag_id VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, tag_id),
  CONSTRAINT fk_user_tag_assignments_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_user_tag_assignments_tag FOREIGN KEY (tag_id) REFERENCES user_tags(id)
);

CREATE TABLE IF NOT EXISTS user_persona_assignments (
  user_id VARCHAR(64) NOT NULL,
  persona_id VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, persona_id),
  CONSTRAINT fk_user_persona_assignments_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_user_persona_assignments_persona FOREIGN KEY (persona_id) REFERENCES personas(id)
);

CREATE TABLE IF NOT EXISTS experiment_assignments (
  experiment_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  variant_id VARCHAR(64) NOT NULL,
  assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (experiment_id, user_id),
  CONSTRAINT fk_experiment_assignments_experiment FOREIGN KEY (experiment_id) REFERENCES experiments(id),
  CONSTRAINT fk_experiment_assignments_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_experiment_assignments_variant FOREIGN KEY (variant_id) REFERENCES experiment_variants(id)
);

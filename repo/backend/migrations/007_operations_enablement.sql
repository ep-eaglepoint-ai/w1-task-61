CREATE TABLE IF NOT EXISTS announcements (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'draft',
  target_roles_json JSON NOT NULL,
  published_at TIMESTAMP NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_announcements_status_time (status, created_at)
);

CREATE TABLE IF NOT EXISTS campaigns (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  summary TEXT NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'draft',
  target_roles_json JSON NOT NULL,
  starts_at TIMESTAMP NULL,
  ends_at TIMESTAMP NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_campaigns_status_time (status, created_at)
);

CREATE TABLE IF NOT EXISTS question_bank (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  category VARCHAR(120) NOT NULL,
  prompt TEXT NOT NULL,
  answer TEXT NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_question_bank_category (category, status)
);

CREATE TABLE IF NOT EXISTS test_papers (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'draft',
  target_roles_json JSON NOT NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_test_papers_status_time (status, created_at)
);

CREATE TABLE IF NOT EXISTS test_paper_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  test_paper_id VARCHAR(64) NOT NULL,
  question_id VARCHAR(64) NOT NULL,
  display_order INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_test_paper_items_paper FOREIGN KEY (test_paper_id) REFERENCES test_papers(id),
  CONSTRAINT fk_test_paper_items_question FOREIGN KEY (question_id) REFERENCES question_bank(id),
  INDEX idx_test_paper_items_paper (test_paper_id)
);

CREATE TABLE IF NOT EXISTS profile_completeness_rules (
  rule_key VARCHAR(64) NOT NULL PRIMARY KEY,
  label VARCHAR(160) NOT NULL,
  message VARCHAR(255) NOT NULL,
  weight INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

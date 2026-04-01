import type {
  AnnouncementSummary,
  CampaignSummary,
  PersonaSummary,
  ProfileCompletenessPrompt,
  ProfileCompletenessSummary,
  QuestionSummary,
  TagSummary,
  TestPaperSummary,
} from '@leaseops/shared'

import type { DatabaseExecutor } from '../../db/client.js'

function parseRoles(value: unknown) {
  if (value == null) {
    return []
  }

  if (typeof value === 'string') {
    return JSON.parse(value) as string[]
  }

  return value as string[]
}

function parseTargetingRow<T extends { target_roles: unknown; target_tag_ids: unknown; target_persona_ids: unknown }>(row: T) {
  return {
    ...row,
    target_roles: parseRoles(row.target_roles),
    target_tag_ids: parseRoles(row.target_tag_ids),
    target_persona_ids: parseRoles(row.target_persona_ids),
  }
}

export async function listAnnouncements(database: DatabaseExecutor): Promise<AnnouncementSummary[]> {
  const rows = await database.query<Array<AnnouncementSummary & { target_roles: unknown; target_tag_ids: unknown; target_persona_ids: unknown }>[number]>(
    `SELECT id, title, body, status, target_roles_json AS target_roles, target_tags_json AS target_tag_ids,
            target_personas_json AS target_persona_ids, published_at, starts_at, ends_at, created_at
     FROM announcements
     ORDER BY created_at DESC`,
  )

  return rows.map((row) => parseTargetingRow(row))
}

export async function createAnnouncementRecord(
  database: DatabaseExecutor,
  input: {
    id: string
    title: string
    body: string
    status: string
    targetRolesJson: string
    targetTagsJson: string
    targetPersonasJson: string
    publishedAt: string | null
    startsAt: string | null
    endsAt: string | null
    createdBy: string
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO announcements (
      id, title, body, status, target_roles_json, target_tags_json, target_personas_json, published_at, starts_at, ends_at, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [input.id, input.title, input.body, input.status, input.targetRolesJson, input.targetTagsJson, input.targetPersonasJson, input.publishedAt, input.startsAt, input.endsAt, input.createdBy],
  )
}

export async function listCampaigns(database: DatabaseExecutor): Promise<CampaignSummary[]> {
  const rows = await database.query<Array<CampaignSummary & { target_roles: unknown; target_tag_ids: unknown; target_persona_ids: unknown }>[number]>(
    `SELECT id, name, summary, status, target_roles_json AS target_roles, target_tags_json AS target_tag_ids,
            target_personas_json AS target_persona_ids, starts_at, ends_at, created_at
     FROM campaigns
     ORDER BY created_at DESC`,
  )

  return rows.map((row) => parseTargetingRow(row))
}

export async function createCampaignRecord(
  database: DatabaseExecutor,
  input: {
    id: string
    name: string
    summary: string
    status: string
    targetRolesJson: string
    targetTagsJson: string
    targetPersonasJson: string
    startsAt: string | null
    endsAt: string | null
    createdBy: string
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO campaigns (
      id, name, summary, status, target_roles_json, target_tags_json, target_personas_json, starts_at, ends_at, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [input.id, input.name, input.summary, input.status, input.targetRolesJson, input.targetTagsJson, input.targetPersonasJson, input.startsAt, input.endsAt, input.createdBy],
  )
}

export async function listTags(database: DatabaseExecutor): Promise<TagSummary[]> {
  return database.query<TagSummary>('SELECT id, name, created_at FROM user_tags ORDER BY name ASC')
}

export async function createTagRecord(database: DatabaseExecutor, input: { id: string; name: string; createdBy: string }): Promise<void> {
  await database.execute('INSERT INTO user_tags (id, name, created_by) VALUES (?, ?, ?)', [input.id, input.name, input.createdBy])
}

export async function listPersonas(database: DatabaseExecutor): Promise<PersonaSummary[]> {
  return database.query<PersonaSummary>('SELECT id, name, description, created_at FROM personas ORDER BY name ASC')
}

export async function createPersonaRecord(
  database: DatabaseExecutor,
  input: { id: string; name: string; description: string; createdBy: string },
): Promise<void> {
  await database.execute('INSERT INTO personas (id, name, description, created_by) VALUES (?, ?, ?, ?)', [input.id, input.name, input.description, input.createdBy])
}

export async function listQuestions(database: DatabaseExecutor): Promise<QuestionSummary[]> {
  return database.query<QuestionSummary>(
    'SELECT id, category, prompt, answer, status, created_at FROM question_bank ORDER BY created_at DESC',
  )
}

export async function createQuestionRecord(
  database: DatabaseExecutor,
  input: { id: string; category: string; prompt: string; answer: string; createdBy: string },
): Promise<void> {
  await database.execute(
    `INSERT INTO question_bank (id, category, prompt, answer, status, created_by)
     VALUES (?, ?, ?, ?, 'active', ?)`,
    [input.id, input.category, input.prompt, input.answer, input.createdBy],
  )
}

export async function listTestPapers(database: DatabaseExecutor): Promise<TestPaperSummary[]> {
  const rows = await database.query<Array<TestPaperSummary & { target_roles: unknown }>[number]>(
    `SELECT test_papers.id, test_papers.title, test_papers.status, test_papers.target_roles_json AS target_roles,
            COUNT(test_paper_items.id) AS question_count, test_papers.created_at
     FROM test_papers
     LEFT JOIN test_paper_items ON test_paper_items.test_paper_id = test_papers.id
     GROUP BY test_papers.id
     ORDER BY test_papers.created_at DESC`,
  )

  return rows.map((row) => ({ ...row, target_roles: parseRoles(row.target_roles) as never }))
}

export async function createTestPaperRecord(
  database: DatabaseExecutor,
  input: { id: string; title: string; status: string; targetRolesJson: string; createdBy: string },
): Promise<void> {
  await database.execute(
    'INSERT INTO test_papers (id, title, status, target_roles_json, created_by) VALUES (?, ?, ?, ?, ?)',
    [input.id, input.title, input.status, input.targetRolesJson, input.createdBy],
  )
}

export async function createTestPaperItems(
  database: DatabaseExecutor,
  items: Array<{ testPaperId: string; questionId: string; displayOrder: number }>,
): Promise<void> {
  for (const item of items) {
    await database.execute(
      'INSERT INTO test_paper_items (test_paper_id, question_id, display_order) VALUES (?, ?, ?)',
      [item.testPaperId, item.questionId, item.displayOrder],
    )
  }
}

export async function listProfileCompletenessRules(database: DatabaseExecutor): Promise<Array<{ rule_key: string; label: string; message: string; weight: number }>> {
  return database.query('SELECT rule_key, label, message, weight FROM profile_completeness_rules ORDER BY weight DESC')
}

export async function getUserProfileFields(database: DatabaseExecutor, userId: string): Promise<{ display_name: string; email: string; require_mfa: number; mfa_enabled: number } | null> {
  const rows = await database.query<{ display_name: string; email: string; require_mfa: number; mfa_enabled: number }>(
    `SELECT users.display_name, users.email, users.require_mfa, COALESCE(mfa_secrets.enabled, 0) AS mfa_enabled
     FROM users
     LEFT JOIN mfa_secrets ON mfa_secrets.user_id = users.id
     WHERE users.id = ?
     LIMIT 1`,
    [userId],
  )

  return rows[0] ?? null
}

export async function buildProfileCompleteness(database: DatabaseExecutor, userId: string): Promise<ProfileCompletenessSummary> {
  const [rules, fields] = await Promise.all([listProfileCompletenessRules(database), getUserProfileFields(database, userId)])

  if (!fields) {
    return { score_percent: 0, threshold_percent: 90, threshold_met: false, prompts: [] }
  }

  let earned = 0
  const prompts: ProfileCompletenessPrompt[] = []
  const total = rules.reduce((sum, rule) => sum + Number(rule.weight), 0)

  for (const rule of rules) {
    let satisfied = false
    if (rule.rule_key === 'display_name') satisfied = fields.display_name.trim().length >= 3
    if (rule.rule_key === 'email') satisfied = fields.email.includes('@')
    if (rule.rule_key === 'mfa_enabled') satisfied = Boolean(fields.require_mfa) && Boolean(fields.mfa_enabled)

    if (satisfied) {
      earned += Number(rule.weight)
    } else {
      prompts.push({
        rule_key: rule.rule_key,
        label: rule.label,
        message: rule.message,
        weight: Number(rule.weight),
      })
    }
  }

  return {
    score_percent: total > 0 ? Math.round((earned / total) * 100) : 0,
    threshold_percent: 90,
    threshold_met: total > 0 ? Math.round((earned / total) * 100) >= 90 : false,
    prompts,
  }
}

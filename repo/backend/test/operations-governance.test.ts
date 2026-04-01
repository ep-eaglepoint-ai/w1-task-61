import { describe, expect, it } from 'vitest'

import { createAnnouncement, createCampaign, createQuestion, createTestPaper, getProfileCompleteness } from '../src/modules/operations/service.js'
import {
  createFeatureFlag,
  createExperiment,
  evaluateExperiments,
  evaluateFeatureFlags,
  generateMonitoringRollup,
  runDataCleansing,
  transitionFeatureFlag,
} from '../src/modules/governance/service.js'

class FakeOpsGovDatabase {
  announcements: Array<Record<string, unknown>> = []
  campaigns: Array<Record<string, unknown>> = []
  questions: Array<Record<string, unknown>> = [
    { id: 'question_seed_1', category: 'billing', prompt: 'Seed question', answer: 'Seed answer', status: 'active', created_at: '2026-04-01 00:00:00' },
  ]
  papers: Array<Record<string, unknown>> = []
  paperItems: Array<Record<string, unknown>> = []
  rules = [
    { rule_key: 'display_name', label: 'Display name present', message: 'Add a complete display name.', weight: 40 },
    { rule_key: 'email', label: 'Email present', message: 'Add an email address.', weight: 40 },
    { rule_key: 'mfa_enabled', label: 'MFA enabled', message: 'Enable MFA.', weight: 20 },
  ]
  user = { display_name: 'Admin User', email: 'admin@leaseops.local', require_mfa: 0 }
  flags: Array<Record<string, unknown>> = []
  flagHistory: Array<Record<string, unknown>> = []
  experiments: Array<Record<string, unknown>> = []
  experimentVariants: Array<Record<string, unknown>> = []
  experimentAssignments: Array<Record<string, unknown>> = []
  requestMetrics = [
    { correlation_id: 'corr_1', actor_id: 'user_bootstrap_admin', session_id: 'sess_1', method: 'GET', path: '/api/v1/flags', status_code: 200, duration_ms: 100, created_at: '2026-04-01 11:10:00' },
    { correlation_id: 'corr_2', actor_id: 'user_bootstrap_admin', session_id: 'sess_1', method: 'POST', path: '/api/v1/flags', status_code: 200, duration_ms: 140, created_at: '2026-04-01 11:20:00' },
    { correlation_id: 'corr_3', actor_id: 'user_bootstrap_admin', session_id: 'sess_1', method: 'POST', path: '/api/v1/monitoring/rollups', status_code: 500, duration_ms: 280, created_at: '2026-04-01 11:30:00' },
  ]
  monitoring: Array<Record<string, unknown>> = []
  cleansingRuns: Array<Record<string, unknown>> = []
  environmentRecords: Array<Record<string, unknown>> = []
  mappingProfiles: Array<Record<string, unknown>> = [
    {
      id: 'mapping_profile_seed_1',
      name: 'NOAA import (imperial)',
      source_timezone: 'America/Chicago',
      temperature_unit: 'f',
      wind_speed_unit: 'mph',
      precipitation_unit: 'in',
      missing_value_strategy: 'fill_zero_precipitation',
      field_mapping: {
        warehouse_name: 'site_name',
        recorded_at: 'observed_local',
        temperature: 'temp_f',
        humidity_pct: 'humidity_pct',
        wind_speed: 'wind_mph',
        precipitation: 'rain_in',
      },
      created_at: '2026-04-01 00:00:00',
    },
  ]

  async query<T>(sql: string, values: unknown[] = []): Promise<T[]> {
    if (sql.includes('FROM announcements')) return [...this.announcements].reverse() as T[]
    if (sql.includes('FROM campaigns')) return [...this.campaigns].reverse() as T[]
    if (sql.includes('FROM question_bank') && sql.includes('ORDER BY created_at DESC')) return [...this.questions].reverse() as T[]
    if (sql.includes('FROM test_papers')) {
      return this.papers.map((paper) => ({ ...paper, question_count: this.paperItems.filter((item) => item.test_paper_id === paper.id).length })) as T[]
    }
    if (sql.includes('FROM profile_completeness_rules')) return this.rules as T[]
    if (sql.includes('FROM users') && sql.includes('WHERE users.id = ?')) return [this.user] as T[]
    if (sql.includes('FROM feature_flags WHERE id = ?')) {
      const flag = this.flags.find((entry) => entry.id === values[0])
      return flag ? ([flag] as T[]) : []
    }
    if (sql.includes('FROM feature_flags')) return [...this.flags].reverse() as T[]
    if (sql.includes('FROM experiments') && sql.includes('ORDER BY created_at DESC')) {
      return [...this.experiments].reverse() as T[]
    }
    if (sql.includes('FROM experiment_variants')) {
      return [...this.experimentVariants] as T[]
    }
    if (sql.includes('FROM experiment_assignments')) {
      return this.experimentAssignments.filter((entry) => entry.experiment_id === values[0] && entry.user_id === values[1]) as T[]
    }
    if (sql.includes('FROM environment_mapping_profiles WHERE id = ?')) {
      const profile = this.mappingProfiles.find((entry) => entry.id === values[0])
      return profile ? ([profile] as T[]) : []
    }
    if (sql.includes('FROM environment_mapping_profiles')) return [...this.mappingProfiles] as T[]
    if (sql.includes('FROM request_metrics')) return this.requestMetrics as T[]
    if (sql.includes('FROM monitoring_rollups')) return [...this.monitoring].reverse() as T[]
    if (sql.includes('FROM data_cleansing_runs')) return [...this.cleansingRuns].reverse() as T[]
    if (sql.includes('FROM environment_normalized_records')) return [...this.environmentRecords].reverse() as T[]
    return []
  }

  async execute(sql: string, values: unknown[] = []): Promise<void> {
    if (sql.includes('INSERT INTO audit_logs')) return
    if (sql.includes('INSERT INTO announcements')) {
      this.announcements.push({
        id: values[0],
        title: values[1],
        body: values[2],
        status: values[3],
        target_roles: JSON.parse(values[4] as string),
        target_tag_ids: JSON.parse(values[5] as string),
        target_persona_ids: JSON.parse(values[6] as string),
        published_at: values[7],
        starts_at: values[8],
        ends_at: values[9],
        created_at: '2026-04-01 00:00:00',
      })
      return
    }
    if (sql.includes('INSERT INTO campaigns')) {
      this.campaigns.push({
        id: values[0],
        name: values[1],
        summary: values[2],
        status: values[3],
        target_roles: JSON.parse(values[4] as string),
        target_tag_ids: JSON.parse(values[5] as string),
        target_persona_ids: JSON.parse(values[6] as string),
        starts_at: values[7],
        ends_at: values[8],
        created_at: '2026-04-01 00:00:00',
      })
      return
    }
    if (sql.includes('INSERT INTO question_bank')) {
      this.questions.push({ id: values[0], category: values[1], prompt: values[2], answer: values[3], status: 'active', created_at: '2026-04-01 00:00:00' })
      return
    }
    if (sql.includes('INSERT INTO test_papers')) {
      this.papers.push({ id: values[0], title: values[1], status: values[2], target_roles: JSON.parse(values[3] as string), created_at: '2026-04-01 00:00:00' })
      return
    }
    if (sql.includes('INSERT INTO test_paper_items')) {
      this.paperItems.push({ test_paper_id: values[0], question_id: values[1], display_order: values[2] })
      return
    }
    if (sql.includes('INSERT INTO feature_flags')) {
      this.flags.push({ id: values[0], flag_key: values[1], label: values[2], description: values[3], status: values[4], rollout_percent: values[5], allowed_roles: JSON.parse(values[6] as string), created_at: '2026-04-01 00:00:00' })
      return
    }
    if (sql.includes('INSERT INTO feature_flag_history')) {
      this.flagHistory.push({ id: values[0] })
      return
    }
    if (sql.includes('UPDATE feature_flags SET status')) {
      const flag = this.flags.find((entry) => entry.id === values[1])
      if (flag) flag.status = values[0]
      return
    }
    if (sql.includes('INSERT INTO experiments')) {
      this.experiments.push({ id: values[0], experiment_key: values[1], label: values[2], status: values[3], flag_id: values[4], created_at: '2026-04-01 00:00:00' })
      return
    }
    if (sql.includes('INSERT INTO experiment_variants')) {
      this.experimentVariants.push({ id: values[0], experiment_id: values[1], key: values[2], label: values[3], allocation_percent: values[4] })
      return
    }
    if (sql.includes('INSERT INTO experiment_assignments')) {
      this.experimentAssignments.push({ experiment_id: values[0], user_id: values[1], variant_id: values[2] })
      return
    }
    if (sql.includes('INSERT INTO monitoring_rollups')) {
      this.monitoring.push({ id: values[0], window_start_at: values[1], window_end_at: values[2], request_count: values[3], error_count: values[4], error_rate_percent: values[5], p95_latency_ms: values[6], created_at: '2026-04-01 00:00:00' })
      return
    }
    if (sql.includes('INSERT INTO data_cleansing_runs')) {
      const mappingProfile = this.mappingProfiles.find((entry) => entry.id === values[2])
      this.cleansingRuns.push({
        id: values[0],
        label: values[1],
        mapping_profile_id: values[2],
        mapping_profile_name: mappingProfile?.name ?? null,
        source_timezone: values[3],
        status: values[4],
        row_count: values[5],
        valid_count: values[6],
        invalid_count: values[7],
        created_at: '2026-04-01 00:00:00',
      })
      return
    }
    if (sql.includes('INSERT INTO environment_normalized_records')) {
      this.environmentRecords.push({
        id: this.environmentRecords.length + 1,
        run_id: values[0],
        warehouse_name: values[1],
        source_recorded_at: values[2],
        recorded_at: values[3],
        temperature_c: values[4],
        humidity_pct: values[5],
        wind_speed_mps: values[6],
        precipitation_mm: values[7],
        quality_tags: JSON.parse(values[9] as string),
        row_status: values[10],
        quality_details: JSON.parse(values[12] as string),
      })
      return
    }
  }

  async transaction<T>(handler: (executor: FakeOpsGovDatabase) => Promise<T>): Promise<T> {
    return handler(this)
  }
}

describe('operations and governance services', () => {
  it('publishes announcements and campaigns and computes profile completeness prompts', async () => {
    const database = new FakeOpsGovDatabase()
    const context = { database: database as never }

    const announcements = await createAnnouncement(context, 'user_bootstrap_admin', 'req_ops_1', {
      title: 'Transfer cutoff',
      body: 'Submit transfer requests before 4 PM.',
      target_roles: ['warehouse_clerk'],
    })
    const campaigns = await createCampaign(context, 'user_bootstrap_admin', 'req_ops_2', {
      name: 'Month-end prep',
      summary: 'Coordinate operations work.',
      target_roles: ['operations_manager'],
    })
    const completeness = await getProfileCompleteness(context, 'user_bootstrap_admin')

    expect(announcements[0]?.title).toBe('Transfer cutoff')
    expect(campaigns[0]?.name).toBe('Month-end prep')
    expect(completeness.score_percent).toBe(80)
  })

  it('adds training questions and publishes a paper', async () => {
    const database = new FakeOpsGovDatabase()
    const context = { database: database as never }

    const questions = await createQuestion(context, 'user_bootstrap_admin', 'req_ops_3', {
      category: 'billing',
      prompt: 'What makes a bill overdue?',
      answer: 'Due date plus grace period elapses.',
    })
    const papers = await createTestPaper(context, 'user_bootstrap_admin', 'req_ops_4', {
      title: 'Billing basics',
      target_roles: ['billing_specialist'],
      question_ids: [questions[0]!.id],
    })

    expect(questions[0]?.prompt).toBe('What makes a bill overdue?')
    expect(papers[0]?.question_count).toBeGreaterThan(0)
  })

  it('creates and transitions feature flags and generates monitoring rollups', async () => {
    const database = new FakeOpsGovDatabase()
    const context = { database: database as never, now: () => new Date('2026-04-01T12:00:00.000Z') }

    const flags = await createFeatureFlag(context, 'user_bootstrap_admin', 'req_gov_1', {
      flag_key: 'ops-v2',
      label: 'Ops V2',
      description: 'Ops rollout',
      rollout_percent: 50,
      allowed_roles: ['operations_manager'],
    })
    await transitionFeatureFlag(context, 'user_bootstrap_admin', 'req_gov_2', flags[0]!.id, 'activate', {})
    const rollups = await generateMonitoringRollup(context, 'user_bootstrap_admin', 'req_gov_3')

    expect(rollups[0]?.request_count).toBe(3)
    expect(database.flags[0]?.status).toBe('active')
  })

  it('evaluates active flags and persists deterministic experiment assignments', async () => {
    const database = new FakeOpsGovDatabase()
    const context = { database: database as never }

    const flags = await createFeatureFlag(context, 'user_bootstrap_admin', 'req_gov_5', {
      flag_key: 'ops-runtime',
      label: 'Ops runtime',
      description: 'Runtime rollout',
      rollout_percent: 100,
      allowed_roles: ['operations_manager'],
    })
    await transitionFeatureFlag(context, 'user_bootstrap_admin', 'req_gov_6', flags[0]!.id, 'activate', {})
    await createExperiment(context, 'user_bootstrap_admin', 'req_gov_7', {
      experiment_key: 'ops-banner-layout',
      label: 'Ops banner',
      flag_id: flags[0]!.id,
      variants: [
        { key: 'control', label: 'Control', allocation_percent: 50 },
        { key: 'dense', label: 'Dense', allocation_percent: 50 },
      ],
    })

    const flagEvaluations = await evaluateFeatureFlags(context, { id: 'user_ops_1', roles: ['operations_manager'] })
    const experimentAssignments = await evaluateExperiments(context, { id: 'user_ops_1', roles: ['operations_manager'] })

    expect(flagEvaluations[0]).toMatchObject({ enabled: true, reason: 'enabled' })
    expect(experimentAssignments[0]?.assigned_variant).toBeTruthy()
    expect(database.experimentAssignments).toHaveLength(1)
  })

  it('runs data cleansing and tags invalid environment rows', async () => {
    const database = new FakeOpsGovDatabase()
    const context = { database: database as never }

    const result = await runDataCleansing(context, 'user_bootstrap_admin', 'req_gov_4', {
      label: 'Warehouse climate batch',
      mapping_profile_id: 'mapping_profile_seed_1',
      rows: [
        { site_name: 'Main Warehouse', observed_local: '2026-04-01T10:00:00', temp_f: 71.6, humidity_pct: 55, wind_mph: 4.5, rain_in: 0.02 },
        { site_name: 'Overflow Warehouse', observed_local: '2026-04-01T10:00:00', temp_f: 88, humidity_pct: null, wind_mph: 4.4, rain_in: null },
      ],
    })

    expect(result.runs[0]?.invalid_count).toBe(1)
    expect(result.records.find((record) => record.row_status === 'invalid')?.quality_tags).toContain('missing_required')
  })
})

import { beforeEach, describe, expect, it, vi } from 'vitest'

const repositoryMocks = vi.hoisted(() => ({
  createDataCleansingRun: vi.fn(),
  createEnvironmentMappingProfileRecord: vi.fn(),
  createEnvironmentRecords: vi.fn(),
  createExperimentRecord: vi.fn(),
  createExperimentVariants: vi.fn(),
  createFeatureFlagHistory: vi.fn(),
  createFeatureFlagRecord: vi.fn(),
  createMonitoringRollupRecord: vi.fn(),
  findEnvironmentMappingProfileById: vi.fn(),
  findFeatureFlagById: vi.fn(),
  getRequestMetricsWindow: vi.fn(),
  listAuditLogs: vi.fn(),
  listDataCleansingRuns: vi.fn(),
  listEnvironmentMappingProfiles: vi.fn(),
  listEnvironmentRecords: vi.fn(),
  listExperiments: vi.fn(),
  listFeatureFlags: vi.fn(),
  listJobRuns: vi.fn(),
  listMonitoringRollups: vi.fn(),
  listPrivacyAccessLogs: vi.fn(),
  updateFeatureFlagState: vi.fn(),
}))
const auditMocks = vi.hoisted(() => ({
  writeAuditLog: vi.fn(),
}))

vi.mock('../src/modules/governance/repository.js', () => ({
  buildSystemReadiness: vi.fn(() => ({
    backup_script_path: 'scripts/backup-db.sh',
    restore_script_path: 'scripts/restore-db.sh',
    release_checklist_path: '',
    security_review_path: '',
    backup_restore_ready: true,
    release_checklist_ready: false,
    regression_commands: ['pnpm test'],
  })),
  createDataCleansingRun: repositoryMocks.createDataCleansingRun,
  createEnvironmentMappingProfileRecord: repositoryMocks.createEnvironmentMappingProfileRecord,
  createEnvironmentRecords: repositoryMocks.createEnvironmentRecords,
  createExperimentRecord: repositoryMocks.createExperimentRecord,
  createExperimentVariants: repositoryMocks.createExperimentVariants,
  createFeatureFlagHistory: repositoryMocks.createFeatureFlagHistory,
  createFeatureFlagRecord: repositoryMocks.createFeatureFlagRecord,
  createMonitoringRollupRecord: repositoryMocks.createMonitoringRollupRecord,
  findEnvironmentMappingProfileById: repositoryMocks.findEnvironmentMappingProfileById,
  findFeatureFlagById: repositoryMocks.findFeatureFlagById,
  getRequestMetricsWindow: repositoryMocks.getRequestMetricsWindow,
  listAuditLogs: repositoryMocks.listAuditLogs,
  listDataCleansingRuns: repositoryMocks.listDataCleansingRuns,
  listEnvironmentMappingProfiles: repositoryMocks.listEnvironmentMappingProfiles,
  listEnvironmentRecords: repositoryMocks.listEnvironmentRecords,
  listExperiments: repositoryMocks.listExperiments,
  listFeatureFlags: repositoryMocks.listFeatureFlags,
  listJobRuns: repositoryMocks.listJobRuns,
  listMonitoringRollups: repositoryMocks.listMonitoringRollups,
  listPrivacyAccessLogs: repositoryMocks.listPrivacyAccessLogs,
  updateFeatureFlagState: repositoryMocks.updateFeatureFlagState,
}))

vi.mock('../src/modules/audit/service.js', () => ({
  writeAuditLog: auditMocks.writeAuditLog,
}))

import { createExperiment, runDataCleansing } from '../src/modules/governance/service.js'

function createDatabase() {
  return {
    transaction: async <T>(handler: (executor: { execute: typeof vi.fn; query: typeof vi.fn }) => Promise<T>) => handler({ execute: vi.fn(), query: vi.fn() }),
  }
}

describe('governance service remediation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('creates experiment definitions with backend variant records', async () => {
    repositoryMocks.findFeatureFlagById.mockResolvedValue({ id: 'flag_seed_1', flag_key: 'phase7-ops-workspace', rollout_percent: 100, allowed_roles: ['administrator'] })
    repositoryMocks.listExperiments.mockResolvedValue([
      {
        id: 'experiment_1',
        experiment_key: 'ops-banner-layout',
        label: 'Operations Banner Layout',
        status: 'draft',
        flag_id: 'flag_seed_1',
        variants: [
          { id: 'variant_1', key: 'control', label: 'Control', allocation_percent: 50 },
          { id: 'variant_2', key: 'treatment', label: 'Treatment', allocation_percent: 50 },
        ],
        created_at: '2026-04-01 10:00:00',
      },
    ])

    const result = await createExperiment(
      { database: createDatabase() as never },
      'user_1',
      'corr_1',
      {
        experiment_key: 'ops-banner-layout',
        label: 'Operations Banner Layout',
        flag_id: 'flag_seed_1',
        variants: [
          { key: 'control', label: 'Control', allocation_percent: 50 },
          { key: 'treatment', label: 'Treatment', allocation_percent: 50 },
        ],
      },
    )

    expect(repositoryMocks.createExperimentRecord).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ experimentKey: 'ops-banner-layout', flagId: 'flag_seed_1' }))
    expect(repositoryMocks.createExperimentVariants).toHaveBeenCalledWith(
      expect.anything(),
      expect.arrayContaining([
        expect.objectContaining({ key: 'control', allocationPercent: 50 }),
        expect.objectContaining({ key: 'treatment', allocationPercent: 50 }),
      ]),
    )
    expect(result[0]?.variants).toHaveLength(2)
  })

  it('normalizes mapped environmental rows with timezone alignment, unit conversion, and missing-value detail', async () => {
    repositoryMocks.findEnvironmentMappingProfileById.mockResolvedValue({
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
      created_at: '2026-04-01 09:00:00',
    })
    repositoryMocks.listDataCleansingRuns.mockResolvedValue([])
    repositoryMocks.listEnvironmentRecords.mockResolvedValue([])

    await runDataCleansing(
      { database: createDatabase() as never, now: () => new Date('2026-04-01T12:00:00Z') },
      'user_1',
      'corr_1',
      {
        label: 'Warehouse climate batch',
        mapping_profile_id: 'mapping_profile_seed_1',
        rows: [
          {
            site_name: 'Main Warehouse',
            observed_local: '2026-04-01T10:00:00',
            temp_f: 71.6,
            humidity_pct: 55,
            wind_mph: 4.5,
            rain_in: 0.02,
          },
          {
            site_name: 'Overflow Warehouse',
            observed_local: '2026-04-01T11:00:00',
            temp_f: 88,
            humidity_pct: null,
            wind_mph: null,
            rain_in: null,
          },
        ],
      },
    )

    expect(repositoryMocks.createDataCleansingRun).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ mappingProfileId: 'mapping_profile_seed_1', sourceTimezone: 'America/Chicago', invalidCount: 1 }),
    )
    expect(repositoryMocks.createEnvironmentRecords).toHaveBeenCalledWith(
      expect.anything(),
      expect.arrayContaining([
        expect.objectContaining({
          warehouseName: 'Main Warehouse',
          recordedAt: '2026-04-01 15:00:00',
          temperatureC: 22,
          windSpeedMps: 2.01,
          precipitationMm: 0.51,
          rowStatus: 'valid',
        }),
        expect.objectContaining({
          warehouseName: 'Overflow Warehouse',
          precipitationMm: 0,
          rowStatus: 'invalid',
          detail: 'Missing value for humidity pct.',
        }),
      ]),
    )

    const secondRecord = repositoryMocks.createEnvironmentRecords.mock.calls[0][1][1]
    expect(JSON.parse(secondRecord.qualityDetailsJson)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'missing_filled', field: 'precipitation' }),
        expect.objectContaining({ code: 'missing_required', field: 'humidity_pct', severity: 'error' }),
      ]),
    )
  })
})

import { beforeEach, describe, expect, it, vi } from 'vitest'

const repositoryMocks = vi.hoisted(() => ({
  createAnnouncementRecord: vi.fn(),
  createCampaignRecord: vi.fn(),
  createPersonaRecord: vi.fn(),
  createQuestionRecord: vi.fn(),
  createTagRecord: vi.fn(),
  createTestPaperItems: vi.fn(),
  createTestPaperRecord: vi.fn(),
  listAnnouncements: vi.fn(),
  listCampaigns: vi.fn(),
  listPersonas: vi.fn(),
  listQuestions: vi.fn(),
  listTags: vi.fn(),
  listTestPapers: vi.fn(),
  buildProfileCompleteness: vi.fn(),
}))
const authRepositoryMocks = vi.hoisted(() => ({
  listPersonaAssignmentsForUser: vi.fn(),
  listTagAssignmentsForUser: vi.fn(),
}))
const auditMocks = vi.hoisted(() => ({
  writeAuditLog: vi.fn(),
}))

vi.mock('../src/modules/operations/repository.js', () => ({
  buildProfileCompleteness: repositoryMocks.buildProfileCompleteness,
  createAnnouncementRecord: repositoryMocks.createAnnouncementRecord,
  createCampaignRecord: repositoryMocks.createCampaignRecord,
  createPersonaRecord: repositoryMocks.createPersonaRecord,
  createQuestionRecord: repositoryMocks.createQuestionRecord,
  createTagRecord: repositoryMocks.createTagRecord,
  createTestPaperItems: repositoryMocks.createTestPaperItems,
  createTestPaperRecord: repositoryMocks.createTestPaperRecord,
  listAnnouncements: repositoryMocks.listAnnouncements,
  listCampaigns: repositoryMocks.listCampaigns,
  listPersonas: repositoryMocks.listPersonas,
  listQuestions: repositoryMocks.listQuestions,
  listTags: repositoryMocks.listTags,
  listTestPapers: repositoryMocks.listTestPapers,
}))

vi.mock('../src/modules/audit/service.js', () => ({
  writeAuditLog: auditMocks.writeAuditLog,
}))

vi.mock('../src/modules/auth/repository.js', () => authRepositoryMocks)

import { createAnnouncement, createPersona, createTag, getAnnouncements } from '../src/modules/operations/service.js'

function createDatabase() {
  return {
    transaction: async <T>(handler: (executor: { execute: typeof vi.fn; query: typeof vi.fn }) => Promise<T>) => handler({ execute: vi.fn(), query: vi.fn() }),
  }
}

describe('operations service remediation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authRepositoryMocks.listTagAssignmentsForUser.mockResolvedValue(['tag_seed_high_priority'])
    authRepositoryMocks.listPersonaAssignmentsForUser.mockResolvedValue(['persona_seed_dispatch'])
  })

  it('persists expanded announcement targeting and publication windows', async () => {
    repositoryMocks.listAnnouncements.mockResolvedValue([
      {
        id: 'announcement_1',
        title: 'Warehouse window',
        body: 'Updated policy.',
        status: 'published',
        target_roles: ['operations_manager'],
        target_tag_ids: ['tag_seed_high_priority'],
        target_persona_ids: ['persona_seed_dispatch'],
        published_at: '2026-04-01 09:00:00',
        starts_at: '2026-04-01 10:00:00',
        ends_at: '2026-04-03 10:00:00',
        created_at: '2026-04-01 09:00:00',
      },
    ])

    const result = await createAnnouncement(
      { database: createDatabase() as never },
      'user_1',
      'corr_1',
      {
        title: 'Warehouse window',
        body: 'Updated policy.',
        target_roles: ['operations_manager'],
        target_tag_ids: ['tag_seed_high_priority'],
        target_persona_ids: ['persona_seed_dispatch'],
        starts_at: '2026-04-01T10:00:00Z',
        ends_at: '2026-04-03T10:00:00Z',
      },
    )

    expect(repositoryMocks.createAnnouncementRecord).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        title: 'Warehouse window',
        targetRolesJson: JSON.stringify(['operations_manager']),
        targetTagsJson: JSON.stringify(['tag_seed_high_priority']),
        targetPersonasJson: JSON.stringify(['persona_seed_dispatch']),
        startsAt: '2026-04-01 10:00:00',
        endsAt: '2026-04-03 10:00:00',
      }),
    )
    expect(auditMocks.writeAuditLog).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ eventType: 'operations.announcement.created', action: 'operations.publish' }),
    )
    expect(result[0]?.target_tag_ids).toEqual(['tag_seed_high_priority'])
  })

  it('creates tag and persona registry records through the service layer', async () => {
    repositoryMocks.listTags.mockResolvedValue([{ id: 'tag_1', name: 'night-shift', created_at: '2026-04-01 09:00:00' }])
    repositoryMocks.listPersonas.mockResolvedValue([
      { id: 'persona_1', name: 'Dispatch Coordinator', description: 'Handles escalations.', created_at: '2026-04-01 09:00:00' },
    ])

    const database = createDatabase() as never
    const tags = await createTag({ database }, 'user_1', 'corr_tag', { name: 'night-shift' })
    const personas = await createPersona({ database }, 'user_1', 'corr_persona', {
      name: 'Dispatch Coordinator',
      description: 'Handles escalations.',
    })

    expect(repositoryMocks.createTagRecord).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ name: 'night-shift' }))
    expect(repositoryMocks.createPersonaRecord).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ name: 'Dispatch Coordinator' }))
    expect(tags).toHaveLength(1)
    expect(personas[0]?.description).toContain('escalations')
  })

  it('filters published operations content by role, audience assignment, and publication window', async () => {
    repositoryMocks.listAnnouncements.mockResolvedValue([
      {
        id: 'announcement_visible',
        title: 'Visible announcement',
        body: 'Visible to dispatch audience.',
        status: 'published',
        target_roles: ['warehouse_clerk'],
        target_tag_ids: ['tag_seed_high_priority'],
        target_persona_ids: ['persona_seed_dispatch'],
        published_at: '2026-04-01 08:00:00',
        starts_at: '2026-04-01 08:00:00',
        ends_at: '2026-04-03 08:00:00',
        created_at: '2026-04-01 08:00:00',
      },
      {
        id: 'announcement_hidden',
        title: 'Hidden announcement',
        body: 'Audience mismatch.',
        status: 'published',
        target_roles: ['operations_manager'],
        target_tag_ids: ['tag_other'],
        target_persona_ids: ['persona_other'],
        published_at: '2026-04-01 08:00:00',
        starts_at: '2026-04-01 08:00:00',
        ends_at: '2026-04-03 08:00:00',
        created_at: '2026-04-01 08:00:00',
      },
      {
        id: 'announcement_expired',
        title: 'Expired announcement',
        body: 'Expired window.',
        status: 'published',
        target_roles: ['warehouse_clerk'],
        target_tag_ids: [],
        target_persona_ids: [],
        published_at: '2026-03-20 08:00:00',
        starts_at: '2026-03-20 08:00:00',
        ends_at: '2026-03-21 08:00:00',
        created_at: '2026-03-20 08:00:00',
      },
    ])

    const result = await getAnnouncements(
      { database: createDatabase() as never, now: () => new Date('2026-04-01T12:00:00.000Z') },
      { id: 'user_warehouse_1', roles: ['warehouse_clerk'], permissions: ['training.read'] },
    )

    expect(result).toEqual([
      expect.objectContaining({ id: 'announcement_visible' }),
    ])
  })
})

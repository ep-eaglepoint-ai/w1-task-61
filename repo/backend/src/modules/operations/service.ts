import crypto from 'node:crypto'

import type {
  AnnouncementCreatePayload,
  AnnouncementSummary,
  AuthenticatedUser,
  CampaignCreatePayload,
  CampaignSummary,
  PersonaCreatePayload,
  PersonaSummary,
  ProfileCompletenessSummary,
  QuestionCreatePayload,
  QuestionSummary,
  TagCreatePayload,
  TagSummary,
  TestPaperCreatePayload,
  TestPaperSummary,
} from '@leaseops/shared'

import type { DatabaseClient } from '../../db/client.js'
import { HttpError } from '../../lib/http-error.js'
import { listPersonaAssignmentsForUser, listTagAssignmentsForUser } from '../auth/repository.js'
import { writeAuditLog } from '../audit/service.js'
import {
  buildProfileCompleteness,
  createAnnouncementRecord,
  createCampaignRecord,
  createPersonaRecord,
  createQuestionRecord,
  createTagRecord,
  createTestPaperItems,
  createTestPaperRecord,
  listAnnouncements,
  listCampaigns,
  listPersonas,
  listQuestions,
  listTags,
  listTestPapers,
} from './repository.js'

export interface OperationsServiceContext {
  database: DatabaseClient
  now?: () => Date
}

type OperationsActor = Pick<AuthenticatedUser, 'id' | 'roles' | 'permissions'> | { userId: string; roles: string[]; permissions: string[] }

function getNow(context: OperationsServiceContext): Date {
  return context.now ? context.now() : new Date()
}

function toActor(actor: OperationsActor) {
  return 'userId' in actor
    ? actor
    : {
        userId: actor.id,
        roles: actor.roles,
        permissions: actor.permissions,
      }
}

async function listActorAudience(context: OperationsServiceContext, userId: string) {
  const [tagIds, personaIds] = await Promise.all([
    listTagAssignmentsForUser(context.database, userId),
    listPersonaAssignmentsForUser(context.database, userId),
  ])

  return { tagIds, personaIds }
}

function canBypassTargeting(actor: ReturnType<typeof toActor>) {
  return actor.roles.includes('administrator')
    || actor.roles.includes('operations_manager')
    || actor.permissions.includes('operations.manage_targeting')
    || actor.permissions.includes('operations.publish')
}

function isWithinPublicationWindow(now: Date, startsAt: string | null, endsAt: string | null) {
  const nowTime = now.getTime()
  const startsAtTime = startsAt ? new Date(startsAt).getTime() : null
  const endsAtTime = endsAt ? new Date(endsAt).getTime() : null

  return (startsAtTime == null || startsAtTime <= nowTime) && (endsAtTime == null || endsAtTime >= nowTime)
}

function matchesTargeting(
  entry: { target_roles: string[]; target_tag_ids: string[]; target_persona_ids: string[] },
  actor: ReturnType<typeof toActor>,
  audience: { tagIds: string[]; personaIds: string[] },
) {
  const roleMatch = entry.target_roles.some((role) => actor.roles.includes(role))
  const tagMatch = entry.target_tag_ids.some((tagId) => audience.tagIds.includes(tagId))
  const personaMatch = entry.target_persona_ids.some((personaId) => audience.personaIds.includes(personaId))

  return roleMatch || tagMatch || personaMatch
}

async function filterAudienceEntries<T extends {
  status: string
  starts_at: string | null
  ends_at: string | null
  target_roles: string[]
  target_tag_ids: string[]
  target_persona_ids: string[]
}>(
  context: OperationsServiceContext,
  actor: OperationsActor,
  entries: T[],
) {
  const normalizedActor = toActor(actor)

  if (canBypassTargeting(normalizedActor)) {
    return entries
  }

  const audience = await listActorAudience(context, normalizedActor.userId)
  const now = getNow(context)

  return entries.filter((entry) => entry.status !== 'archived'
    && isWithinPublicationWindow(now, entry.starts_at, entry.ends_at)
    && matchesTargeting(entry, normalizedActor, audience))
}

export async function getAnnouncements(
  context: OperationsServiceContext,
  actor: OperationsActor,
): Promise<AnnouncementSummary[]> {
  return filterAudienceEntries(context, actor, await listAnnouncements(context.database))
}

function normalizeTargeting(payload: {
  target_roles: string[]
  target_tag_ids?: string[]
  target_persona_ids?: string[]
}) {
  return {
    targetRoles: payload.target_roles.map((value) => value.trim()).filter(Boolean),
    targetTagIds: (payload.target_tag_ids ?? []).map((value) => value.trim()).filter(Boolean),
    targetPersonaIds: (payload.target_persona_ids ?? []).map((value) => value.trim()).filter(Boolean),
  }
}

function assertTargetingPresent(targeting: ReturnType<typeof normalizeTargeting>) {
  if (targeting.targetRoles.length + targeting.targetTagIds.length + targeting.targetPersonaIds.length === 0) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'At least one role, tag, or persona target is required.')
  }
}

function toDbTimestamp(value?: string): string | null {
  return value ? value.slice(0, 19).replace('T', ' ') : null
}

function assertValidWindow(startsAt?: string, endsAt?: string) {
  if (startsAt && endsAt && new Date(endsAt).getTime() < new Date(startsAt).getTime()) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'ends_at must be equal to or later than starts_at.')
  }
}

export async function createAnnouncement(
  context: OperationsServiceContext,
  actorId: string,
  correlationId: string,
  payload: AnnouncementCreatePayload,
): Promise<AnnouncementSummary[]> {
  const targeting = normalizeTargeting(payload)

  if (!payload.title.trim() || !payload.body.trim()) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'title and body are required.')
  }

  assertTargetingPresent(targeting)
  assertValidWindow(payload.starts_at, payload.ends_at)

  await context.database.transaction(async (tx) => {
    await createAnnouncementRecord(tx, {
      id: `announcement_${crypto.randomUUID()}`,
      title: payload.title.trim(),
      body: payload.body.trim(),
      status: 'published',
      targetRolesJson: JSON.stringify(targeting.targetRoles),
      targetTagsJson: JSON.stringify(targeting.targetTagIds),
      targetPersonasJson: JSON.stringify(targeting.targetPersonaIds),
      publishedAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
      startsAt: toDbTimestamp(payload.starts_at),
      endsAt: toDbTimestamp(payload.ends_at),
      createdBy: actorId,
    })
    await writeAuditLog(tx, {
      eventType: 'operations.announcement.created',
      action: 'operations.publish',
      actorId,
      resourceType: 'announcement',
      resourceId: payload.title.trim(),
      summary: `Published announcement ${payload.title.trim()}.`,
      correlationId,
    })
  })

  return listAnnouncements(context.database)
}

export async function getCampaigns(
  context: OperationsServiceContext,
  actor: OperationsActor,
): Promise<CampaignSummary[]> {
  return filterAudienceEntries(context, actor, await listCampaigns(context.database))
}

export async function createCampaign(
  context: OperationsServiceContext,
  actorId: string,
  correlationId: string,
  payload: CampaignCreatePayload,
): Promise<CampaignSummary[]> {
  const targeting = normalizeTargeting(payload)

  if (!payload.name.trim() || !payload.summary.trim()) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'name and summary are required.')
  }

  assertTargetingPresent(targeting)
  assertValidWindow(payload.starts_at, payload.ends_at)

  await context.database.transaction(async (tx) => {
    await createCampaignRecord(tx, {
      id: `campaign_${crypto.randomUUID()}`,
      name: payload.name.trim(),
      summary: payload.summary.trim(),
      status: 'active',
      targetRolesJson: JSON.stringify(targeting.targetRoles),
      targetTagsJson: JSON.stringify(targeting.targetTagIds),
      targetPersonasJson: JSON.stringify(targeting.targetPersonaIds),
      startsAt: toDbTimestamp(payload.starts_at),
      endsAt: toDbTimestamp(payload.ends_at),
      createdBy: actorId,
    })
    await writeAuditLog(tx, {
      eventType: 'operations.campaign.created',
      action: 'operations.manage_targeting',
      actorId,
      resourceType: 'campaign',
      resourceId: payload.name.trim(),
      summary: `Created campaign ${payload.name.trim()}.`,
      correlationId,
    })
  })

  return listCampaigns(context.database)
}

export async function getTags(context: OperationsServiceContext): Promise<TagSummary[]> {
  return listTags(context.database)
}

export async function createTag(
  context: OperationsServiceContext,
  actorId: string,
  correlationId: string,
  payload: TagCreatePayload,
): Promise<TagSummary[]> {
  if (!payload.name.trim()) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'name is required.')
  }

  await context.database.transaction(async (tx) => {
    await createTagRecord(tx, {
      id: `tag_${crypto.randomUUID()}`,
      name: payload.name.trim(),
      createdBy: actorId,
    })
    await writeAuditLog(tx, {
      eventType: 'operations.tag.created',
      action: 'operations.manage_targeting',
      actorId,
      resourceType: 'user_tag',
      resourceId: payload.name.trim(),
      summary: `Created audience tag ${payload.name.trim()}.`,
      correlationId,
    })
  })

  return listTags(context.database)
}

export async function getPersonas(context: OperationsServiceContext): Promise<PersonaSummary[]> {
  return listPersonas(context.database)
}

export async function createPersona(
  context: OperationsServiceContext,
  actorId: string,
  correlationId: string,
  payload: PersonaCreatePayload,
): Promise<PersonaSummary[]> {
  if (!payload.name.trim() || !payload.description.trim()) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'name and description are required.')
  }

  await context.database.transaction(async (tx) => {
    await createPersonaRecord(tx, {
      id: `persona_${crypto.randomUUID()}`,
      name: payload.name.trim(),
      description: payload.description.trim(),
      createdBy: actorId,
    })
    await writeAuditLog(tx, {
      eventType: 'operations.persona.created',
      action: 'operations.manage_targeting',
      actorId,
      resourceType: 'persona',
      resourceId: payload.name.trim(),
      summary: `Created persona ${payload.name.trim()}.`,
      correlationId,
    })
  })

  return listPersonas(context.database)
}

export async function getQuestions(context: OperationsServiceContext): Promise<QuestionSummary[]> {
  return listQuestions(context.database)
}

export async function createQuestion(
  context: OperationsServiceContext,
  actorId: string,
  correlationId: string,
  payload: QuestionCreatePayload,
): Promise<QuestionSummary[]> {
  if (!payload.category.trim() || !payload.prompt.trim() || !payload.answer.trim()) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'category, prompt, and answer are required.')
  }

  await context.database.transaction(async (tx) => {
    await createQuestionRecord(tx, {
      id: `question_${crypto.randomUUID()}`,
      category: payload.category.trim(),
      prompt: payload.prompt.trim(),
      answer: payload.answer.trim(),
      createdBy: actorId,
    })
    await writeAuditLog(tx, {
      eventType: 'training.question.created',
      action: 'training.manage',
      actorId,
      resourceType: 'question',
      resourceId: payload.category.trim(),
      summary: `Added training question in ${payload.category.trim()}.`,
      correlationId,
    })
  })

  return listQuestions(context.database)
}

export async function getTestPapers(context: OperationsServiceContext): Promise<TestPaperSummary[]> {
  return listTestPapers(context.database)
}

export async function createTestPaper(
  context: OperationsServiceContext,
  actorId: string,
  correlationId: string,
  payload: TestPaperCreatePayload,
): Promise<TestPaperSummary[]> {
  if (!payload.title.trim() || payload.question_ids.length === 0 || payload.target_roles.length === 0) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'title, question_ids, and target_roles are required.')
  }

  const paperId = `paper_${crypto.randomUUID()}`

  await context.database.transaction(async (tx) => {
    await createTestPaperRecord(tx, {
      id: paperId,
      title: payload.title.trim(),
      status: 'published',
      targetRolesJson: JSON.stringify(payload.target_roles),
      createdBy: actorId,
    })
    await createTestPaperItems(
      tx,
      payload.question_ids.map((questionId, index) => ({
        testPaperId: paperId,
        questionId,
        displayOrder: index + 1,
      })),
    )
    await writeAuditLog(tx, {
      eventType: 'training.paper.created',
      action: 'training.manage',
      actorId,
      resourceType: 'test_paper',
      resourceId: paperId,
      summary: `Published training paper ${payload.title.trim()}.`,
      correlationId,
    })
  })

  return listTestPapers(context.database)
}

export async function getProfileCompleteness(context: OperationsServiceContext, userId: string): Promise<ProfileCompletenessSummary> {
  return buildProfileCompleteness(context.database, userId)
}

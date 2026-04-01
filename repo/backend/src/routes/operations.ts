import Router from '@koa/router'
import type {
  AnnouncementCreatePayload,
  AnnouncementSummary,
  CampaignCreatePayload,
  CampaignSummary,
  CollectionPage,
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

import type { AppConfig } from '../config.js'
import type { DatabaseClient } from '../db/client.js'
import { applyCollectionView, matchesAnyText, readQueryNumber, readQueryString, readSortDirection, wantsPagedResponse } from '../lib/collections.js'
import { createSuccess } from '../lib/http.js'
import { HttpError } from '../lib/http-error.js'
import { requireAuth, requireCsrf, requirePermission, requireSignedRequest } from '../modules/auth/middleware.js'
import {
  createAnnouncement,
  createCampaign,
  createPersona,
  createQuestion,
  createTag,
  createTestPaper,
  getAnnouncements,
  getCampaigns,
  getPersonas,
  getProfileCompleteness,
  getQuestions,
  getTags,
  getTestPapers,
} from '../modules/operations/service.js'

function createServiceContext(database: DatabaseClient) {
  return { database }
}

export function createOperationsRouter(config: AppConfig, database: DatabaseClient): Router {
  const router = new Router()

  router.get('/operations/announcements', requireAuth(config, database), requirePermission('training.read'), async (ctx) => {
    const payload = await getAnnouncements(createServiceContext(database), ctx.state.auth!)
    const status = readQueryString(ctx.query.status)
    const query = readQueryString(ctx.query.q)
    const view = applyCollectionView(payload.filter((entry) => (!status || entry.status === status)
      && matchesAnyText(query, [entry.title, entry.body])), {
      defaultSortBy: 'created_at',
      sortAccessors: {
        created_at: (entry) => entry.created_at,
        published_at: (entry) => entry.published_at,
        status: (entry) => entry.status,
        title: (entry) => entry.title,
      },
      page: readQueryNumber(ctx.query.page),
      pageSize: readQueryNumber(ctx.query.page_size),
      sortBy: readQueryString(ctx.query.sort_by),
      sortOrder: readSortDirection(ctx.query.sort_order ?? ctx.query.order),
    })
    ctx.body = wantsPagedResponse(ctx.query)
      ? createSuccess<CollectionPage<AnnouncementSummary>>(view as CollectionPage<AnnouncementSummary>, ctx.state.correlationId)
      : createSuccess<AnnouncementSummary[]>(view as AnnouncementSummary[], ctx.state.correlationId)
  })

  router.get('/operations/tags', requireAuth(config, database), requirePermission('training.read'), async (ctx) => {
    const payload = await getTags(createServiceContext(database))
    ctx.body = createSuccess<TagSummary[]>(payload, ctx.state.correlationId)
  })

  router.post('/operations/tags', requireAuth(config, database), requirePermission('operations.manage_targeting'), requireCsrf(config, database), requireSignedRequest(config, database), async (ctx) => {
    const body = ctx.request.body as TagCreatePayload
    if (!body) throw new HttpError(422, 'VALIDATION_ERROR', 'Tag payload is required.')
    const payload = await createTag(createServiceContext(database), ctx.state.auth!.userId, ctx.state.correlationId, body)
    ctx.status = 201
    ctx.body = createSuccess<TagSummary[]>(payload, ctx.state.correlationId)
  })

  router.get('/operations/personas', requireAuth(config, database), requirePermission('training.read'), async (ctx) => {
    const payload = await getPersonas(createServiceContext(database))
    ctx.body = createSuccess<PersonaSummary[]>(payload, ctx.state.correlationId)
  })

  router.post('/operations/personas', requireAuth(config, database), requirePermission('operations.manage_targeting'), requireCsrf(config, database), requireSignedRequest(config, database), async (ctx) => {
    const body = ctx.request.body as PersonaCreatePayload
    if (!body) throw new HttpError(422, 'VALIDATION_ERROR', 'Persona payload is required.')
    const payload = await createPersona(createServiceContext(database), ctx.state.auth!.userId, ctx.state.correlationId, body)
    ctx.status = 201
    ctx.body = createSuccess<PersonaSummary[]>(payload, ctx.state.correlationId)
  })

  router.post('/operations/announcements', requireAuth(config, database), requirePermission('operations.publish'), requireCsrf(config, database), requireSignedRequest(config, database), async (ctx) => {
    const body = ctx.request.body as AnnouncementCreatePayload
    if (!body) throw new HttpError(422, 'VALIDATION_ERROR', 'Announcement payload is required.')
    const payload = await createAnnouncement(createServiceContext(database), ctx.state.auth!.userId, ctx.state.correlationId, body)
    ctx.status = 201
    ctx.body = createSuccess<AnnouncementSummary[]>(payload, ctx.state.correlationId)
  })

  router.get('/operations/campaigns', requireAuth(config, database), requirePermission('training.read'), async (ctx) => {
    const payload = await getCampaigns(createServiceContext(database), ctx.state.auth!)
    const status = readQueryString(ctx.query.status)
    const query = readQueryString(ctx.query.q)
    const view = applyCollectionView(payload.filter((entry) => (!status || entry.status === status)
      && matchesAnyText(query, [entry.name, entry.summary])), {
      defaultSortBy: 'created_at',
      sortAccessors: {
        created_at: (entry) => entry.created_at,
        name: (entry) => entry.name,
        starts_at: (entry) => entry.starts_at,
        status: (entry) => entry.status,
      },
      page: readQueryNumber(ctx.query.page),
      pageSize: readQueryNumber(ctx.query.page_size),
      sortBy: readQueryString(ctx.query.sort_by),
      sortOrder: readSortDirection(ctx.query.sort_order ?? ctx.query.order),
    })
    ctx.body = wantsPagedResponse(ctx.query)
      ? createSuccess<CollectionPage<CampaignSummary>>(view as CollectionPage<CampaignSummary>, ctx.state.correlationId)
      : createSuccess<CampaignSummary[]>(view as CampaignSummary[], ctx.state.correlationId)
  })

  router.post('/operations/campaigns', requireAuth(config, database), requirePermission('operations.manage_targeting'), requireCsrf(config, database), requireSignedRequest(config, database), async (ctx) => {
    const body = ctx.request.body as CampaignCreatePayload
    if (!body) throw new HttpError(422, 'VALIDATION_ERROR', 'Campaign payload is required.')
    const payload = await createCampaign(createServiceContext(database), ctx.state.auth!.userId, ctx.state.correlationId, body)
    ctx.status = 201
    ctx.body = createSuccess<CampaignSummary[]>(payload, ctx.state.correlationId)
  })

  router.get('/operations/questions', requireAuth(config, database), requirePermission('training.read'), async (ctx) => {
    const payload = await getQuestions(createServiceContext(database))
    const status = readQueryString(ctx.query.status)
    const query = readQueryString(ctx.query.q)
    const view = applyCollectionView(payload.filter((entry) => (!status || entry.status === status)
      && matchesAnyText(query, [entry.category, entry.prompt, entry.answer])), {
      defaultSortBy: 'created_at',
      sortAccessors: {
        category: (entry) => entry.category,
        created_at: (entry) => entry.created_at,
        prompt: (entry) => entry.prompt,
        status: (entry) => entry.status,
      },
      page: readQueryNumber(ctx.query.page),
      pageSize: readQueryNumber(ctx.query.page_size),
      sortBy: readQueryString(ctx.query.sort_by),
      sortOrder: readSortDirection(ctx.query.sort_order ?? ctx.query.order),
    })
    ctx.body = wantsPagedResponse(ctx.query)
      ? createSuccess<CollectionPage<QuestionSummary>>(view as CollectionPage<QuestionSummary>, ctx.state.correlationId)
      : createSuccess<QuestionSummary[]>(view as QuestionSummary[], ctx.state.correlationId)
  })

  router.post('/operations/questions', requireAuth(config, database), requirePermission('training.manage'), requireCsrf(config, database), requireSignedRequest(config, database), async (ctx) => {
    const body = ctx.request.body as QuestionCreatePayload
    if (!body) throw new HttpError(422, 'VALIDATION_ERROR', 'Question payload is required.')
    const payload = await createQuestion(createServiceContext(database), ctx.state.auth!.userId, ctx.state.correlationId, body)
    ctx.status = 201
    ctx.body = createSuccess<QuestionSummary[]>(payload, ctx.state.correlationId)
  })

  router.get('/operations/test-papers', requireAuth(config, database), requirePermission('training.read'), async (ctx) => {
    const payload = await getTestPapers(createServiceContext(database))
    const status = readQueryString(ctx.query.status)
    const query = readQueryString(ctx.query.q)
    const view = applyCollectionView(payload.filter((entry) => (!status || entry.status === status)
      && matchesAnyText(query, [entry.title])), {
      defaultSortBy: 'created_at',
      sortAccessors: {
        created_at: (entry) => entry.created_at,
        question_count: (entry) => entry.question_count,
        status: (entry) => entry.status,
        title: (entry) => entry.title,
      },
      page: readQueryNumber(ctx.query.page),
      pageSize: readQueryNumber(ctx.query.page_size),
      sortBy: readQueryString(ctx.query.sort_by),
      sortOrder: readSortDirection(ctx.query.sort_order ?? ctx.query.order),
    })
    ctx.body = wantsPagedResponse(ctx.query)
      ? createSuccess<CollectionPage<TestPaperSummary>>(view as CollectionPage<TestPaperSummary>, ctx.state.correlationId)
      : createSuccess<TestPaperSummary[]>(view as TestPaperSummary[], ctx.state.correlationId)
  })

  router.post('/operations/test-papers', requireAuth(config, database), requirePermission('training.manage'), requireCsrf(config, database), requireSignedRequest(config, database), async (ctx) => {
    const body = ctx.request.body as TestPaperCreatePayload
    if (!body) throw new HttpError(422, 'VALIDATION_ERROR', 'Test paper payload is required.')
    const payload = await createTestPaper(createServiceContext(database), ctx.state.auth!.userId, ctx.state.correlationId, body)
    ctx.status = 201
    ctx.body = createSuccess<TestPaperSummary[]>(payload, ctx.state.correlationId)
  })

  router.get('/operations/profile-completeness', requireAuth(config, database), requirePermission('training.read'), async (ctx) => {
    const payload = await getProfileCompleteness(createServiceContext(database), ctx.state.auth!.userId)
    ctx.body = createSuccess<ProfileCompletenessSummary>(payload, ctx.state.correlationId)
  })

  return router
}

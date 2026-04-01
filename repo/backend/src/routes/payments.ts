import Router from '@koa/router'
import type {
  CollectionPage,
  DuplicateReferenceResult,
  FundLedgerEntrySummary,
  PaymentPostingPayload,
  PaymentPostingSummary,
  ReconciliationRunDetail,
  ReconciliationRunRequest,
  ReconciliationRunSummary,
  StatementImportPayload,
  StatementImportSummary,
  WeChatNotificationPayload,
} from '@leaseops/shared'

import type { AppConfig } from '../config.js'
import type { DatabaseClient } from '../db/client.js'
import { applyCollectionView, matchesAnyText, readQueryNumber, readQueryString, readSortDirection, wantsPagedResponse } from '../lib/collections.js'
import { createSuccess } from '../lib/http.js'
import { HttpError } from '../lib/http-error.js'
import { requireAuth, requireCsrf, requirePermission, requireSignedRequest } from '../modules/auth/middleware.js'
import {
  getFundLedger,
  getReconciliationRun,
  importWeChatStatement,
  ingestWeChatNotification,
  listPayments,
  listReconciliations,
  listStatementImportSummaries,
  postOfflinePayment,
  runReconciliation,
} from '../modules/payments/service.js'

function createServiceContext(database: DatabaseClient) {
  return { database }
}

export function createPaymentsRouter(config: AppConfig, database: DatabaseClient): Router {
  const router = new Router()

  router.get('/payments/offline-postings', requireAuth(config, database), requirePermission('payments.post'), async (ctx) => {
    const payload = await listPayments(createServiceContext(database))
    const query = readQueryString(ctx.query.q)
    const status = readQueryString(ctx.query.status)
    const paymentMethod = readQueryString(ctx.query.payment_method)
    const source = readQueryString(ctx.query.source)
    const customerId = readQueryString(ctx.query.customer_id)
    const filtered = payload.filter((posting) => (!status || posting.status === status)
      && (!paymentMethod || posting.payment_method === paymentMethod)
      && (!source || posting.source === source)
      && (!customerId || posting.customer_id === customerId)
      && matchesAnyText(query, [posting.payment_reference, posting.customer_name, posting.receipt_number]))
    const view = applyCollectionView(filtered, {
      defaultSortBy: 'posted_at',
      sortAccessors: {
        amount_minor: (posting) => posting.amount_minor,
        created_at: (posting) => posting.created_at,
        customer_name: (posting) => posting.customer_name,
        posted_at: (posting) => posting.posted_at,
        status: (posting) => posting.status,
      },
      page: readQueryNumber(ctx.query.page),
      pageSize: readQueryNumber(ctx.query.page_size),
      sortBy: readQueryString(ctx.query.sort_by),
      sortOrder: readSortDirection(ctx.query.sort_order ?? ctx.query.order),
    })
    ctx.body = wantsPagedResponse(ctx.query)
      ? createSuccess<CollectionPage<PaymentPostingSummary>>(view as CollectionPage<PaymentPostingSummary>, ctx.state.correlationId)
      : createSuccess<PaymentPostingSummary[]>(view as PaymentPostingSummary[], ctx.state.correlationId)
  })

  router.post(
    '/payments/offline-postings',
    requireAuth(config, database),
    requirePermission('payments.post'),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      const body = ctx.request.body as PaymentPostingPayload

      if (!body) {
        throw new HttpError(422, 'VALIDATION_ERROR', 'Payment posting payload is required.')
      }

      const payload = await postOfflinePayment(createServiceContext(database), ctx.state.auth!.userId, ctx.state.correlationId, body)
      ctx.status = 'result' in payload ? 200 : 201
      ctx.body = createSuccess<PaymentPostingSummary | DuplicateReferenceResult>(payload, ctx.state.correlationId)
    },
  )

  router.get('/payments/wechat/statement-imports', requireAuth(config, database), requirePermission('payments.import_wechat'), async (ctx) => {
    const payload = await listStatementImportSummaries(createServiceContext(database))
    const query = readQueryString(ctx.query.q)
    const view = applyCollectionView(payload.filter((entry) => matchesAnyText(query, [entry.statement_label, entry.parser_profile])), {
      defaultSortBy: 'created_at',
      sortAccessors: {
        created_at: (entry) => entry.created_at,
        invalid_row_count: (entry) => entry.invalid_row_count,
        row_count: (entry) => entry.row_count,
        statement_label: (entry) => entry.statement_label,
      },
      page: readQueryNumber(ctx.query.page),
      pageSize: readQueryNumber(ctx.query.page_size),
      sortBy: readQueryString(ctx.query.sort_by),
      sortOrder: readSortDirection(ctx.query.sort_order ?? ctx.query.order),
    })
    ctx.body = wantsPagedResponse(ctx.query)
      ? createSuccess<CollectionPage<StatementImportSummary>>(view as CollectionPage<StatementImportSummary>, ctx.state.correlationId)
      : createSuccess<StatementImportSummary[]>(view as StatementImportSummary[], ctx.state.correlationId)
  })

  router.post(
    '/payments/wechat/statement-imports',
    requireAuth(config, database),
    requirePermission('payments.import_wechat'),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      const body = ctx.request.body as StatementImportPayload

      if (!body) {
        throw new HttpError(422, 'VALIDATION_ERROR', 'Statement import payload is required.')
      }

      const payload = await importWeChatStatement(createServiceContext(database), ctx.state.auth!.userId, ctx.state.correlationId, body)
      ctx.status = 201
      ctx.body = createSuccess<StatementImportSummary[]>(payload, ctx.state.correlationId)
    },
  )

  router.post(
    '/payments/wechat/notifications',
    requireAuth(config, database),
    requirePermission('payments.post'),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      const body = ctx.request.body as WeChatNotificationPayload

      if (!body) {
        throw new HttpError(422, 'VALIDATION_ERROR', 'WeChat notification payload is required.')
      }

      const payload = await ingestWeChatNotification(createServiceContext(database), ctx.state.auth!.userId, ctx.state.correlationId, body)
      ctx.status = 'result' in payload ? 200 : 201
      ctx.body = createSuccess<PaymentPostingSummary | DuplicateReferenceResult>(payload, ctx.state.correlationId)
    },
  )

  router.get('/payments/reconciliation-runs', requireAuth(config, database), requirePermission('payments.reconcile'), async (ctx) => {
    const payload = await listReconciliations(createServiceContext(database))
    const status = readQueryString(ctx.query.status)
    const query = readQueryString(ctx.query.q)
    const view = applyCollectionView(payload.filter((entry) => (!status || entry.status === status)
      && matchesAnyText(query, [entry.id, entry.statement_label])), {
      defaultSortBy: 'created_at',
      sortAccessors: {
        created_at: (entry) => entry.created_at,
        duplicate_count: (entry) => entry.duplicate_count,
        matched_count: (entry) => entry.matched_count,
        status: (entry) => entry.status,
      },
      page: readQueryNumber(ctx.query.page),
      pageSize: readQueryNumber(ctx.query.page_size),
      sortBy: readQueryString(ctx.query.sort_by),
      sortOrder: readSortDirection(ctx.query.sort_order ?? ctx.query.order),
    })
    ctx.body = wantsPagedResponse(ctx.query)
      ? createSuccess<CollectionPage<ReconciliationRunSummary>>(view as CollectionPage<ReconciliationRunSummary>, ctx.state.correlationId)
      : createSuccess<ReconciliationRunSummary[]>(view as ReconciliationRunSummary[], ctx.state.correlationId)
  })

  router.post(
    '/payments/reconciliation-runs',
    requireAuth(config, database),
    requirePermission('payments.reconcile'),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      const body = ctx.request.body as ReconciliationRunRequest

      if (!body) {
        throw new HttpError(422, 'VALIDATION_ERROR', 'Reconciliation run payload is required.')
      }

      const payload = await runReconciliation(createServiceContext(database), ctx.state.auth!.userId, ctx.state.correlationId, body)
      ctx.status = 201
      ctx.body = createSuccess<ReconciliationRunSummary[]>(payload, ctx.state.correlationId)
    },
  )

  router.get('/payments/reconciliation-runs/:runId', requireAuth(config, database), requirePermission('payments.reconcile'), async (ctx) => {
    const payload = await getReconciliationRun(createServiceContext(database), ctx.params.runId)
    ctx.body = createSuccess<ReconciliationRunDetail>(payload, ctx.state.correlationId)
  })

  router.get('/payments/fund-ledger', requireAuth(config, database), requirePermission('payments.reconcile'), async (ctx) => {
    const payload = await getFundLedger(createServiceContext(database))
    const entryType = readQueryString(ctx.query.entry_type)
    const customerId = readQueryString(ctx.query.customer_id)
    const query = readQueryString(ctx.query.q)
    const view = applyCollectionView(payload.filter((entry) => (!entryType || entry.entry_type === entryType)
      && (!customerId || entry.customer_id === customerId)
      && matchesAnyText(query, [entry.customer_name, entry.bill_number, entry.payment_posting_id])), {
      defaultSortBy: 'created_at',
      sortAccessors: {
        amount_minor: (entry) => entry.amount_minor,
        created_at: (entry) => entry.created_at,
        customer_name: (entry) => entry.customer_name,
        entry_type: (entry) => entry.entry_type,
      },
      page: readQueryNumber(ctx.query.page),
      pageSize: readQueryNumber(ctx.query.page_size),
      sortBy: readQueryString(ctx.query.sort_by),
      sortOrder: readSortDirection(ctx.query.sort_order ?? ctx.query.order),
    })
    ctx.body = wantsPagedResponse(ctx.query)
      ? createSuccess<CollectionPage<FundLedgerEntrySummary>>(view as CollectionPage<FundLedgerEntrySummary>, ctx.state.correlationId)
      : createSuccess<FundLedgerEntrySummary[]>(view as FundLedgerEntrySummary[], ctx.state.correlationId)
  })

  return router
}

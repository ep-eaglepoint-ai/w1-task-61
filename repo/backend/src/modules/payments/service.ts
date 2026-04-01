import crypto from 'node:crypto'

import type {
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

import type { DatabaseClient } from '../../db/client.js'
import { HttpError } from '../../lib/http-error.js'
import { writeAuditLog } from '../audit/service.js'
import { applyBillPayment, createReceiptRecord, findBillsByIds } from '../billing/repository.js'
import { findCustomerById } from '../orders/repository.js'
import {
  buildReconciliationRunDetail,
  createFundLedgerEntry,
  createPaymentAllocations,
  createPaymentPostingRecord,
  createPaymentReferenceRecord,
  createReconciliationRunItems,
  createReconciliationRunRecord,
  createStatementImportRecord,
  createStatementRows,
  findPaymentReference,
  listFundLedgerEntries,
  listPaymentPostings,
  listReconciliationRuns,
  listStatementImports,
  listWeChatPostingsInWindow,
  getStatementImportRows,
} from './repository.js'

export interface PaymentsServiceContext {
  database: DatabaseClient
  now?: () => Date
}

function toIsoTimestamp(value: string, fieldName: string): string {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    throw new HttpError(422, 'VALIDATION_ERROR', `${fieldName} must be a valid ISO timestamp.`)
  }

  return date.toISOString()
}

function toDatabaseTimestamp(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value)
  return date.toISOString().slice(0, 19).replace('T', ' ')
}

function createNumber(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`
}

async function postPaymentInternal(
  context: PaymentsServiceContext,
  actorId: string,
  correlationId: string,
  payload: PaymentPostingPayload,
  source: 'offline' | 'wechat_notification',
  transactionId: string | null,
): Promise<PaymentPostingSummary | DuplicateReferenceResult> {
  if (!payload.customer_id || payload.bill_ids.length === 0) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'customer_id and at least one bill_id are required.')
  }

  if (!payload.payment_reference.trim()) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'payment_reference is required.')
  }

  if (payload.amount.amount_minor <= 0) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Payment amount must be greater than zero.')
  }

  const postedAtIso = toIsoTimestamp(payload.posted_at, 'posted_at')
  const paymentReference = payload.payment_reference.trim()
  const existingReference = await findPaymentReference(context.database, paymentReference)

  if (existingReference) {
    return {
      result: 'duplicate_reference',
      payment_reference: paymentReference,
      existing_posting_id: existingReference.payment_posting_id,
    }
  }

  const [customer, bills] = await Promise.all([
    findCustomerById(context.database, payload.customer_id),
    findBillsByIds(context.database, payload.bill_ids),
  ])

  if (!customer) {
    throw new HttpError(404, 'NOT_FOUND', 'Customer was not found.')
  }

  if (bills.length !== payload.bill_ids.length) {
    throw new HttpError(404, 'NOT_FOUND', 'One or more target bills were not found.')
  }

  for (const bill of bills) {
    if (bill.customer_id !== payload.customer_id) {
      throw new HttpError(409, 'CONFLICT', 'All bills in a payment posting must belong to the selected customer.')
    }

    if (!['generated', 'issued', 'partially_paid', 'overdue', 'penalized'].includes(bill.status)) {
      throw new HttpError(409, 'STATE_TRANSITION_BLOCKED', `Bill ${bill.bill_number} cannot accept a payment in its current state.`)
    }
  }

  const outstanding = bills.reduce((total, bill) => total + Number(bill.balance_minor), 0)

  if (payload.amount.amount_minor > outstanding) {
    throw new HttpError(409, 'PAYMENT_EXCEEDS_BALANCE', 'Payment amount exceeds the remaining balance for the selected bills.', {
      outstanding_minor: outstanding,
    })
  }

  const postingId = `payment_${crypto.randomUUID()}`
  const receiptId = `receipt_${crypto.randomUUID()}`
  const receiptNumber = createNumber('RCP')
  let remaining = payload.amount.amount_minor

  await context.database.transaction(async (tx) => {
    await createPaymentPostingRecord(tx, {
      id: postingId,
      customerId: payload.customer_id,
      paymentMethod: payload.payment_method,
      source,
      paymentReference,
      transactionId,
      amountMinor: payload.amount.amount_minor,
      currencyCode: payload.amount.currency,
      status: 'allocated',
      postedAt: toDatabaseTimestamp(postedAtIso),
      notes: payload.notes?.trim() || null,
      createdBy: actorId,
    })

    await createPaymentReferenceRecord(tx, {
      paymentReference,
      paymentPostingId: postingId,
      source,
    })

    const allocations: Array<{ paymentPostingId: string; billId: string; allocatedMinor: number }> = []

    for (const bill of bills) {
      if (remaining <= 0) {
        break
      }

      const allocatedMinor = Math.min(remaining, Number(bill.balance_minor))
      const newPaidMinor = Number(bill.amount_paid_minor) + allocatedMinor
      const newBalanceMinor = Number(bill.balance_minor) - allocatedMinor
      const newStatus = newBalanceMinor === 0 ? 'paid' : 'partially_paid'

      await applyBillPayment(tx, {
        billId: bill.id,
        amountPaidMinor: newPaidMinor,
        balanceMinor: newBalanceMinor,
        status: newStatus,
        closedAt: newBalanceMinor === 0 ? toDatabaseTimestamp(postedAtIso) : null,
      })

      allocations.push({
        paymentPostingId: postingId,
        billId: bill.id,
        allocatedMinor,
      })

      await createFundLedgerEntry(tx, {
        id: `fund_${crypto.randomUUID()}`,
        entryType: 'payment_allocated',
        direction: 'credit',
        customerId: payload.customer_id,
        billId: bill.id,
        paymentPostingId: postingId,
        amountMinor: allocatedMinor,
        currencyCode: payload.amount.currency,
        referenceText: `Allocated ${paymentReference} to ${bill.bill_number}`,
        createdBy: actorId,
      })

      remaining -= allocatedMinor
    }

    await createPaymentAllocations(tx, allocations)

    await createFundLedgerEntry(tx, {
      id: `fund_${crypto.randomUUID()}`,
      entryType: 'payment_posted',
      direction: 'credit',
      customerId: payload.customer_id,
      billId: null,
      paymentPostingId: postingId,
      amountMinor: payload.amount.amount_minor,
      currencyCode: payload.amount.currency,
      referenceText: `Posted payment ${paymentReference}`,
      createdBy: actorId,
    })

    await createReceiptRecord(tx, {
      id: receiptId,
      billId: null,
      paymentPostingId: postingId,
      receiptNumber,
      receiptType: 'payment',
      issuedAt: toDatabaseTimestamp(postedAtIso),
      amountMinor: payload.amount.amount_minor,
      currencyCode: payload.amount.currency,
      createdBy: actorId,
    })

    await writeAuditLog(tx, {
      eventType: 'payment.posted',
      action: 'payment.post',
      actorId,
      resourceType: 'payment_posting',
      resourceId: postingId,
      summary: `Posted ${payload.payment_method} payment ${paymentReference}.`,
      correlationId,
      metadata: {
        source,
        amount_minor: payload.amount.amount_minor,
      },
    })
  })

  const postings = await listPaymentPostings(context.database)
  const posting = postings.find((entry) => entry.id === postingId)

  if (!posting) {
    throw new HttpError(500, 'INTERNAL_ERROR', 'Payment posting was not created as expected.', undefined, true)
  }

  return posting
}

export async function listPayments(context: PaymentsServiceContext): Promise<PaymentPostingSummary[]> {
  return listPaymentPostings(context.database)
}

export async function postOfflinePayment(
  context: PaymentsServiceContext,
  actorId: string,
  correlationId: string,
  payload: PaymentPostingPayload,
): Promise<PaymentPostingSummary | DuplicateReferenceResult> {
  if (!['cash', 'check', 'card'].includes(payload.payment_method)) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Offline payments must use cash, check, or card methods.')
  }

  return postPaymentInternal(context, actorId, correlationId, payload, 'offline', null)
}

export async function importWeChatStatement(
  context: PaymentsServiceContext,
  actorId: string,
  correlationId: string,
  payload: StatementImportPayload,
): Promise<StatementImportSummary[]> {
  if (!payload.statement_label.trim() || !payload.parser_profile.trim()) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'statement_label and parser_profile are required.')
  }

  if (payload.rows.length === 0) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'At least one statement row is required.')
  }

  const importId = `stmt_${crypto.randomUUID()}`
  let validRowCount = 0
  let invalidRowCount = 0

  const normalizedRows = payload.rows.map((row) => {
    const paymentReference = row.payment_reference.trim()
    const postedAt = row.posted_at ? new Date(row.posted_at) : null
    const isValid = Boolean(
      paymentReference &&
        row.amount_minor > 0 &&
        row.currency === 'USD' &&
        postedAt &&
        !Number.isNaN(postedAt.getTime()),
    )

    if (isValid) {
      validRowCount += 1
    } else {
      invalidRowCount += 1
    }

    return {
      statementImportId: importId,
      paymentReference: paymentReference || 'invalid-reference',
      amountMinor: Math.max(0, row.amount_minor),
      currencyCode: row.currency,
      postedAt: toDatabaseTimestamp(row.posted_at),
      rawDescription: row.raw_description?.trim() || null,
      rowStatus: isValid ? ('valid' as const) : ('invalid' as const),
      invalidReason: isValid ? null : 'Missing reference, unsupported currency, amount, or timestamp.',
    }
  })

  await context.database.transaction(async (tx) => {
    await createStatementImportRecord(tx, {
      id: importId,
      statementLabel: payload.statement_label.trim(),
      parserProfile: payload.parser_profile.trim(),
      rowCount: payload.rows.length,
      validRowCount,
      invalidRowCount,
      createdBy: actorId,
    })
    await createStatementRows(tx, normalizedRows)

    await writeAuditLog(tx, {
      eventType: 'wechat.statement.imported',
      action: 'payments.import_wechat',
      actorId,
      resourceType: 'statement_import',
      resourceId: importId,
      summary: `Imported WeChat statement ${payload.statement_label.trim()}.`,
      correlationId,
      metadata: {
        row_count: payload.rows.length,
        valid_row_count: validRowCount,
        invalid_row_count: invalidRowCount,
      },
    })
  })

  return listStatementImports(context.database)
}

export async function listStatementImportSummaries(context: PaymentsServiceContext): Promise<StatementImportSummary[]> {
  return listStatementImports(context.database)
}

export async function ingestWeChatNotification(
  context: PaymentsServiceContext,
  actorId: string,
  correlationId: string,
  payload: WeChatNotificationPayload,
): Promise<PaymentPostingSummary | DuplicateReferenceResult> {
  if (!payload.transaction_id.trim()) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'transaction_id is required for WeChat notifications.')
  }

  return postPaymentInternal(
    context,
    actorId,
    correlationId,
    {
      customer_id: payload.customer_id,
      bill_ids: payload.bill_ids,
      payment_method: 'wechat',
      amount: payload.amount,
      payment_reference: payload.payment_reference,
      posted_at: payload.posted_at,
      notes: payload.notes,
    },
    'wechat_notification',
    payload.transaction_id.trim(),
  )
}

export async function listReconciliations(context: PaymentsServiceContext): Promise<ReconciliationRunSummary[]> {
  return listReconciliationRuns(context.database)
}

export async function runReconciliation(
  context: PaymentsServiceContext,
  actorId: string,
  correlationId: string,
  payload: ReconciliationRunRequest,
): Promise<ReconciliationRunSummary[]> {
  if (!payload.statement_import_id && !(payload.window_start_at && payload.window_end_at)) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'statement_import_id or a full date window is required.')
  }

  const runId = `reconcile_${crypto.randomUUID()}`
  const startAt = payload.window_start_at ? toDatabaseTimestamp(payload.window_start_at) : null
  const endAt = payload.window_end_at ? toDatabaseTimestamp(payload.window_end_at) : null
  const importRows = payload.statement_import_id ? await getStatementImportRows(context.database, payload.statement_import_id) : []
  const seenReferences = new Set<string>()
  const matchedReferences = new Set<string>()
  const items: Array<{ outcome: string; paymentReference: string; amountMinor: number; currencyCode: string; detail: string | null }> = []
  let matchedCount = 0
  let duplicateCount = 0
  let unmatchedInternalCount = 0
  let unmatchedExternalCount = 0
  let invalidRecordCount = 0

  for (const row of importRows) {
    if (row.row_status === 'invalid') {
      invalidRecordCount += 1
      items.push({
        outcome: 'invalid_record',
        paymentReference: row.payment_reference,
        amountMinor: Number(row.amount_minor),
        currencyCode: row.currency_code,
        detail: row.invalid_reason,
      })
      continue
    }

    if (seenReferences.has(row.payment_reference)) {
      duplicateCount += 1
      items.push({
        outcome: 'duplicate',
        paymentReference: row.payment_reference,
        amountMinor: Number(row.amount_minor),
        currencyCode: row.currency_code,
        detail: 'Duplicate reference inside the imported statement.',
      })
      continue
    }

    seenReferences.add(row.payment_reference)
    const internal = await findPaymentReference(context.database, row.payment_reference)

    if (internal) {
      matchedCount += 1
      matchedReferences.add(row.payment_reference)
      items.push({
        outcome: 'matched',
        paymentReference: row.payment_reference,
        amountMinor: Number(row.amount_minor),
        currencyCode: row.currency_code,
        detail: `Matched payment posting ${internal.payment_posting_id}.`,
      })
    } else {
      unmatchedExternalCount += 1
      items.push({
        outcome: 'unmatched_external',
        paymentReference: row.payment_reference,
        amountMinor: Number(row.amount_minor),
        currencyCode: row.currency_code,
        detail: 'No internal payment posting uses this reference.',
      })
    }
  }

  const internalPostings = await listWeChatPostingsInWindow(context.database, startAt, endAt)

  for (const posting of internalPostings) {
    if (matchedReferences.has(posting.payment_reference) || seenReferences.has(posting.payment_reference)) {
      continue
    }

    unmatchedInternalCount += 1
    items.push({
      outcome: 'unmatched_internal',
      paymentReference: posting.payment_reference,
      amountMinor: Number(posting.amount_minor),
      currencyCode: posting.currency,
      detail: 'Internal WeChat posting missing from imported statement rows.',
    })
  }

  const status = duplicateCount + unmatchedInternalCount + unmatchedExternalCount + invalidRecordCount > 0
    ? 'completed_with_exceptions'
    : 'completed'

  await context.database.transaction(async (tx) => {
    await createReconciliationRunRecord(tx, {
      id: runId,
      status,
      statementImportId: payload.statement_import_id ?? null,
      windowStartAt: startAt,
      windowEndAt: endAt,
      matchedCount,
      duplicateCount,
      unmatchedInternalCount,
      unmatchedExternalCount,
      invalidRecordCount,
      createdBy: actorId,
    })

    await createReconciliationRunItems(
      tx,
      items.map((item) => ({
        reconciliationRunId: runId,
        outcome: item.outcome,
        paymentReference: item.paymentReference,
        amountMinor: item.amountMinor,
        currencyCode: item.currencyCode,
        detail: item.detail,
      })),
    )

    await writeAuditLog(tx, {
      eventType: 'payments.reconciliation.completed',
      action: 'payments.reconcile',
      actorId,
      resourceType: 'reconciliation_run',
      resourceId: runId,
      summary: 'Completed payment reconciliation run.',
      correlationId,
      metadata: {
        matched_count: matchedCount,
        duplicate_count: duplicateCount,
        unmatched_internal_count: unmatchedInternalCount,
        unmatched_external_count: unmatchedExternalCount,
        invalid_record_count: invalidRecordCount,
      },
    })
  })

  return listReconciliationRuns(context.database)
}

export async function getReconciliationRun(context: PaymentsServiceContext, runId: string): Promise<ReconciliationRunDetail> {
  const run = await buildReconciliationRunDetail(context.database, runId)

  if (!run) {
    throw new HttpError(404, 'NOT_FOUND', 'Reconciliation run was not found.')
  }

  return run
}

export async function getFundLedger(context: PaymentsServiceContext): Promise<FundLedgerEntrySummary[]> {
  return listFundLedgerEntries(context.database)
}

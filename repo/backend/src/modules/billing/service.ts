import crypto from 'node:crypto'

import type {
  AuthenticatedUser,
  BillActionResult,
  BillCreatePayload,
  BillDetail,
  BillSummary,
  BillWaivePayload,
  BillingRunRequest,
  BillingRunSummary,
  BillingScheduleCreatePayload,
  BillingScheduleSummary,
  InvoiceSummary,
  ReceiptSummary,
} from '@leaseops/shared'

import type { DatabaseClient, DatabaseExecutor } from '../../db/client.js'
import { HttpError } from '../../lib/http-error.js'
import { assertBillReadScope, canReadBill, type ScopeActor } from '../auth/access-scope.js'
import { writeAuditLog } from '../audit/service.js'
import { findCustomerById } from '../orders/repository.js'
import { billingPolicy } from './constants.js'
import {
  advanceBillingSchedule,
  buildBillDetail,
  completeBillingSchedule,
  createBillLines,
  createBillRecord,
  createBillingRunRecord,
  createBillingScheduleRecord,
  createInvoiceRecord,
  createReceiptRecord,
  findBillById,
  findBillingScheduleByOrderId,
  findInvoiceByBillId,
  findInvoiceById,
  findOpenPenaltyBillBySourceBillId,
  findOrderBillingRecord,
  findReceiptById,
  listBillSummaryRecords,
  listBillsDueForPenalty,
  listBillingRuns,
  listBillingSchedules,
  type BillingScheduleScopedRecord,
  listScopedBillsForPaymentPosting,
  listSchedulesDueForGeneration,
  markBillsOverdue,
  toBillSummary,
  updateBillingRunRecord,
  updateBillForIssue,
  updateBillForPenalty,
  updateBillForWaiver,
} from './repository.js'

export interface BillingServiceContext {
  database: DatabaseClient
  now?: () => Date
}

function getNow(context: BillingServiceContext): Date {
  return context.now ? context.now() : new Date()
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

function addDays(value: string | Date, days: number): string {
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString()
}

function addMonths(value: string | Date, months: number): string {
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value)
  date.setUTCMonth(date.getUTCMonth() + months)
  return date.toISOString()
}

function createNumber(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`
}

function validateTerms(input: BillingScheduleCreatePayload['billing_terms']): void {
  if (input.due_in_days <= 0 || input.due_in_days > 90) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'due_in_days must be between 1 and 90.')
  }

  if (input.grace_period_days < 0 || input.grace_period_days > 60) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'grace_period_days must be between 0 and 60.')
  }

  if (input.late_fee_rate_bps <= 0 || input.late_fee_rate_bps > 5000) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'late_fee_rate_bps must be between 1 and 5000.')
  }

  if (input.late_fee_minimum_minor < 0) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'late_fee_minimum_minor cannot be negative.')
  }
}

async function getBillOrThrow(database: DatabaseExecutor, billId: string): Promise<NonNullable<Awaited<ReturnType<typeof findBillById>>>> {
  const bill = await findBillById(database, billId)

  if (!bill) {
    throw new HttpError(404, 'NOT_FOUND', 'Bill was not found.')
  }

  return bill
}

function toActionResult(billId: string, status: BillActionResult['status'], balanceMinor: number): BillActionResult {
  return {
    bill_id: billId,
    status,
    balance_minor: balanceMinor,
  }
}

function toScopeActor(actor: Pick<AuthenticatedUser, 'id' | 'roles'> | ScopeActor): ScopeActor {
  return 'userId' in actor
    ? actor
    : {
        userId: actor.id,
        roles: actor.roles,
      }
}

function toBillingScheduleSummary(record: BillingScheduleScopedRecord): BillingScheduleSummary {
  return {
    id: record.id,
    customer_id: record.customer_id,
    customer_name: record.customer_name,
    order_id: record.order_id,
    order_number: record.order_number,
    schedule_type: record.schedule_type,
    status: record.status,
    amount_minor: record.amount_minor,
    currency: record.currency,
    next_generation_at: record.next_generation_at,
    due_in_days: record.due_in_days,
    grace_period_days: record.grace_period_days,
    late_fee_rate_bps: record.late_fee_rate_bps,
    late_fee_minimum_minor: record.late_fee_minimum_minor,
    notes: record.notes,
    created_at: record.created_at,
  }
}

export async function getBillingSchedules(
  context: BillingServiceContext,
  actor: Pick<AuthenticatedUser, 'id' | 'roles'> | ScopeActor,
): Promise<BillingScheduleSummary[]> {
  const scopeActor = toScopeActor(actor)

  return (await listBillingSchedules(context.database))
    .filter((schedule) => canReadBill(scopeActor, {
      id: schedule.id,
      customer_id: schedule.customer_id,
      order_id: schedule.order_id,
      order_status: schedule.order_status,
      order_created_by: schedule.order_created_by,
      customer_created_by: schedule.customer_created_by,
    }))
    .map((schedule) => toBillingScheduleSummary(schedule))
}

export async function createDirectBill(
  context: BillingServiceContext,
  actorId: string,
  correlationId: string,
  payload: BillCreatePayload,
): Promise<BillSummary[]> {
  if (!payload.customer_id || !payload.bill_type || !payload.description.trim()) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'customer_id, bill_type, and description are required.')
  }

  if (!['initial', 'supplemental'].includes(payload.bill_type)) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Direct bill creation only supports initial or supplemental bill types.')
  }

  if (payload.amount_minor <= 0) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'amount_minor must be greater than zero.')
  }

  const dueAtIso = toIsoTimestamp(payload.due_at, 'due_at')
  const [customerRecord, orderRecord] = await Promise.all([
    findCustomerById(context.database, payload.customer_id),
    payload.order_id ? findOrderBillingRecord(context.database, payload.order_id) : Promise.resolve(null),
  ])

  if (!customerRecord) {
    throw new HttpError(404, 'NOT_FOUND', 'Customer was not found for bill creation.')
  }

  if (payload.order_id && !orderRecord) {
    throw new HttpError(404, 'NOT_FOUND', 'Linked order was not found.')
  }

  if (orderRecord && orderRecord.customer_id !== payload.customer_id) {
    throw new HttpError(409, 'CONFLICT', 'Bill customer does not match the linked order customer.')
  }

  const billId = `bill_${crypto.randomUUID()}`
  const generatedAt = getNow(context).toISOString()

  await context.database.transaction(async (tx) => {
    await createBillRecord(tx, {
      id: billId,
      billNumber: createNumber(payload.bill_type === 'initial' ? 'INI' : 'SUP'),
      scheduleId: null,
      customerId: payload.customer_id,
      orderId: payload.order_id ?? null,
      billType: payload.bill_type,
      status: 'generated',
      currencyCode: 'USD',
      dueAt: toDatabaseTimestamp(dueAtIso),
      generatedAt: toDatabaseTimestamp(generatedAt),
      subtotalMinor: payload.amount_minor,
      taxMinor: 0,
      penaltyMinor: 0,
      totalMinor: payload.amount_minor,
      balanceMinor: payload.amount_minor,
      gracePeriodDays: billingPolicy.defaultGracePeriodDays,
      lateFeeRateBps: billingPolicy.defaultLateFeeRateBps,
      lateFeeMinimumMinor: billingPolicy.defaultLateFeeMinimumMinor,
      sourceBillId: null,
      generationRunId: null,
      createdBy: actorId,
    })
    await createBillLines(tx, [
      {
        billId,
        lineType: payload.bill_type === 'initial' ? 'base' : 'supplemental',
        description: payload.description.trim(),
        quantity: 1,
        unitAmountMinor: payload.amount_minor,
        lineTotalMinor: payload.amount_minor,
      },
    ])
    await writeAuditLog(tx, {
      eventType: `billing.bill.${payload.bill_type}.created`,
      action: 'billing.bill.create',
      actorId,
      resourceType: 'bill',
      resourceId: billId,
      summary: `Created ${payload.bill_type} bill.`,
      correlationId,
      metadata: { order_id: payload.order_id ?? null, amount_minor: payload.amount_minor },
    })
  })

  return (await listBillSummaryRecords(context.database)).map((bill) => toBillSummary(bill))
}

export async function createBillingSchedule(
  context: BillingServiceContext,
  actorId: string,
  correlationId: string,
  payload: BillingScheduleCreatePayload,
): Promise<BillingScheduleSummary[]> {
  if (!payload.customer_id || !payload.order_id) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'customer_id and order_id are required.')
  }

  if (!['monthly', 'one_time'].includes(payload.schedule_type)) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'schedule_type must be monthly or one_time.')
  }

  validateTerms(payload.billing_terms)

  const [orderRecord, existingSchedule] = await Promise.all([
    findOrderBillingRecord(context.database, payload.order_id),
    findBillingScheduleByOrderId(context.database, payload.order_id),
  ])

  if (!orderRecord) {
    throw new HttpError(404, 'NOT_FOUND', 'Order was not found for billing schedule creation.')
  }

  if (orderRecord.customer_id !== payload.customer_id) {
    throw new HttpError(409, 'CONFLICT', 'Billing schedule customer does not match the linked order customer.')
  }

  if (!['paid', 'ticketed', 'fulfilled'].includes(orderRecord.status)) {
    throw new HttpError(409, 'STATE_TRANSITION_BLOCKED', 'Billing schedules can only be created for paid, ticketed, or fulfilled orders.')
  }

  if (existingSchedule) {
    throw new HttpError(409, 'CONFLICT', 'An active billing schedule already exists for this order.')
  }

  const amountMinor = payload.amount_minor ?? Number(orderRecord.pricing_total_minor)

  if (!amountMinor || amountMinor <= 0) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'amount_minor must be greater than zero.')
  }

  const scheduleId = `schedule_${crypto.randomUUID()}`
  const nextGenerationAt = toIsoTimestamp(payload.next_generation_at, 'next_generation_at')

  await context.database.transaction(async (tx) => {
    await createBillingScheduleRecord(tx, {
      id: scheduleId,
      customerId: payload.customer_id,
      orderId: payload.order_id,
      scheduleType: payload.schedule_type,
      amountMinor,
      currencyCode: orderRecord.currency_code,
      nextGenerationAt: toDatabaseTimestamp(nextGenerationAt),
      dueInDays: payload.billing_terms.due_in_days,
      gracePeriodDays: payload.billing_terms.grace_period_days,
      lateFeeRateBps: payload.billing_terms.late_fee_rate_bps,
      lateFeeMinimumMinor: payload.billing_terms.late_fee_minimum_minor,
      notes: payload.notes?.trim() || null,
      createdBy: actorId,
    })

    await writeAuditLog(tx, {
      eventType: 'billing.schedule.created',
      action: 'billing.schedule.create',
      actorId,
      resourceType: 'billing_schedule',
      resourceId: scheduleId,
      summary: `Created billing schedule for ${orderRecord.order_number}.`,
      correlationId,
      metadata: {
        order_id: payload.order_id,
        amount_minor: amountMinor,
        schedule_type: payload.schedule_type,
      },
    })
  })

  return (await listBillingSchedules(context.database)).map((schedule) => toBillingScheduleSummary(schedule))
}

export async function getBillingRuns(context: BillingServiceContext): Promise<BillingRunSummary[]> {
  return listBillingRuns(context.database)
}

export async function triggerBillingRun(
  context: BillingServiceContext,
  actorId: string,
  correlationId: string,
  payload: BillingRunRequest,
): Promise<BillingRunSummary[]> {
  if (!['monthly', 'penalty'].includes(payload.run_type)) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'run_type must be monthly or penalty.')
  }

  const asOfIso = payload.as_of ? toIsoTimestamp(payload.as_of, 'as_of') : getNow(context).toISOString()
  const asOfDb = toDatabaseTimestamp(asOfIso)
  const runId = `bill_run_${crypto.randomUUID()}`
  let generatedBillCount = 0
  let affectedScheduleCount = 0

  await context.database.transaction(async (tx) => {
    await createBillingRunRecord(tx, {
      id: runId,
      runType: payload.run_type,
      status: 'completed',
      asOf: asOfDb,
      generatedBillCount: 0,
      affectedScheduleCount: 0,
      note: payload.note?.trim() || null,
      createdBy: actorId,
    })

    if (payload.run_type === 'monthly') {
      const schedules = await listSchedulesDueForGeneration(tx, asOfDb)
      affectedScheduleCount = schedules.length

      for (const schedule of schedules) {
        const billId = `bill_${crypto.randomUUID()}`
        const dueAtIso = addDays(asOfIso, schedule.due_in_days)

        await createBillRecord(tx, {
          id: billId,
          billNumber: createNumber('BIL'),
          scheduleId: schedule.id,
          customerId: schedule.customer_id,
          orderId: schedule.order_id,
          billType: 'recurring',
          status: 'generated',
          currencyCode: schedule.currency,
          dueAt: toDatabaseTimestamp(dueAtIso),
          generatedAt: asOfDb,
          subtotalMinor: Number(schedule.amount_minor),
          taxMinor: 0,
          penaltyMinor: 0,
          totalMinor: Number(schedule.amount_minor),
          balanceMinor: Number(schedule.amount_minor),
          gracePeriodDays: schedule.grace_period_days,
          lateFeeRateBps: schedule.late_fee_rate_bps,
          lateFeeMinimumMinor: schedule.late_fee_minimum_minor,
          sourceBillId: null,
          generationRunId: runId,
          createdBy: actorId,
        })

        await createBillLines(tx, [
          {
            billId,
            lineType: 'base',
            description: `Recurring billing for ${schedule.order_number}`,
            quantity: 1,
            unitAmountMinor: Number(schedule.amount_minor),
            lineTotalMinor: Number(schedule.amount_minor),
          },
        ])

        generatedBillCount += 1

        if (schedule.schedule_type === 'monthly') {
          await advanceBillingSchedule(tx, {
            scheduleId: schedule.id,
            nextGenerationAt: toDatabaseTimestamp(addMonths(schedule.next_generation_at, 1)),
          })
        } else {
          await completeBillingSchedule(tx, schedule.id)
        }
      }
    } else {
      await markBillsOverdue(tx, asOfDb)
      const overdueBills = await listBillsDueForPenalty(tx, asOfDb)
      affectedScheduleCount = overdueBills.length

      for (const bill of overdueBills) {
        const existingPenalty = await findOpenPenaltyBillBySourceBillId(tx, bill.id)

        if (existingPenalty) {
          continue
        }

        const penaltyAmount = Math.max(
          Math.round((Number(bill.balance_minor) * Number(bill.late_fee_rate_bps)) / 10000),
          Number(bill.late_fee_minimum_minor),
        )

        if (penaltyAmount <= 0) {
          continue
        }

        const penaltyBillId = `bill_${crypto.randomUUID()}`
        await createBillRecord(tx, {
          id: penaltyBillId,
          billNumber: createNumber('PEN'),
          scheduleId: bill.schedule_id,
          customerId: bill.customer_id,
          orderId: bill.order_id,
          billType: 'penalty',
          status: 'generated',
          currencyCode: bill.currency_code,
          dueAt: toDatabaseTimestamp(addDays(asOfIso, billingPolicy.defaultDueInDays)),
          generatedAt: asOfDb,
          subtotalMinor: 0,
          taxMinor: 0,
          penaltyMinor: penaltyAmount,
          totalMinor: penaltyAmount,
          balanceMinor: penaltyAmount,
          gracePeriodDays: bill.grace_period_days,
          lateFeeRateBps: bill.late_fee_rate_bps,
          lateFeeMinimumMinor: bill.late_fee_minimum_minor,
          sourceBillId: bill.id,
          generationRunId: runId,
          createdBy: actorId,
        })

        await createBillLines(tx, [
          {
            billId: penaltyBillId,
            lineType: 'penalty',
            description: `Late fee for ${bill.bill_number}`,
            quantity: 1,
            unitAmountMinor: penaltyAmount,
            lineTotalMinor: penaltyAmount,
          },
        ])

        await updateBillForPenalty(tx, bill.id)
        generatedBillCount += 1
      }
    }

    await updateBillingRunRecord(tx, {
      id: runId,
      status: 'completed',
      generatedBillCount,
      affectedScheduleCount,
      note: payload.note?.trim() || null,
    })

    await writeAuditLog(tx, {
      eventType: `billing.run.${payload.run_type}`,
      action: 'billing.run',
      actorId,
      resourceType: 'billing_run',
      resourceId: runId,
      summary: `Completed ${payload.run_type} billing run.`,
      correlationId,
      metadata: {
        run_type: payload.run_type,
        generated_bill_count: generatedBillCount,
        affected_schedule_count: affectedScheduleCount,
      },
    })
  })

  return getBillingRuns(context)
}

export async function getBills(
  context: BillingServiceContext,
  actor: Pick<AuthenticatedUser, 'id' | 'roles'> | ScopeActor,
): Promise<BillSummary[]> {
  await markBillsOverdue(context.database, toDatabaseTimestamp(getNow(context)))
  const scopeActor = toScopeActor(actor)
  return (await listBillSummaryRecords(context.database))
    .filter((bill) => {
      try {
        assertBillReadScope(scopeActor, bill)
        return true
      } catch {
        return false
      }
    })
    .map((bill) => toBillSummary(bill))
}

export async function getBillDetail(
  context: BillingServiceContext,
  actor: Pick<AuthenticatedUser, 'id' | 'roles'> | ScopeActor,
  billId: string,
): Promise<BillDetail> {
  await markBillsOverdue(context.database, toDatabaseTimestamp(getNow(context)))
  const bill = await getBillOrThrow(context.database, billId)
  assertBillReadScope(toScopeActor(actor), bill)
  return buildBillDetail(context.database, bill)
}

export async function issueBill(
  context: BillingServiceContext,
  actorId: string,
  correlationId: string,
  billId: string,
): Promise<BillActionResult> {
  const bill = await getBillOrThrow(context.database, billId)

  if (bill.status !== 'generated') {
    throw new HttpError(409, 'STATE_TRANSITION_BLOCKED', 'Only generated bills can be issued.')
  }

  const existingInvoice = await findInvoiceByBillId(context.database, billId)

  if (existingInvoice) {
    throw new HttpError(409, 'CONFLICT', 'An invoice already exists for this bill.')
  }

  const issuedAt = getNow(context).toISOString()

  await context.database.transaction(async (tx) => {
    await updateBillForIssue(tx, {
      billId,
      issuedAt: toDatabaseTimestamp(issuedAt),
    })
    await createInvoiceRecord(tx, {
      id: `invoice_${crypto.randomUUID()}`,
      billId,
      invoiceNumber: createNumber('INV'),
      issuedAt: toDatabaseTimestamp(issuedAt),
      totalMinor: Number(bill.total_minor),
      currencyCode: bill.currency_code,
      createdBy: actorId,
    })

    await writeAuditLog(tx, {
      eventType: 'billing.bill.issued',
      action: 'billing.bill.issue',
      actorId,
      resourceType: 'bill',
      resourceId: billId,
      summary: `Issued bill ${bill.bill_number}.`,
      correlationId,
      metadata: {
        bill_type: bill.bill_type,
      },
    })
  })

  return toActionResult(billId, 'issued', Number(bill.balance_minor))
}

export async function waiveBill(
  context: BillingServiceContext,
  actorId: string,
  correlationId: string,
  billId: string,
  payload: BillWaivePayload,
): Promise<BillActionResult> {
  const bill = await getBillOrThrow(context.database, billId)
  const reason = payload.reason.trim()

  if (!reason) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Waive reason is required.')
  }

  if (!['generated', 'issued', 'overdue', 'penalized'].includes(bill.status)) {
    throw new HttpError(409, 'STATE_TRANSITION_BLOCKED', 'Only generated, issued, overdue, or penalized bills can be waived.')
  }

  if (Number(bill.balance_minor) <= 0) {
    throw new HttpError(409, 'CONFLICT', 'Bill has no remaining balance to waive.')
  }

  const waivedAt = getNow(context).toISOString()

  await context.database.transaction(async (tx) => {
    await createBillLines(tx, [
      {
        billId,
        lineType: 'waiver',
        description: `Waiver applied: ${reason}`,
        quantity: 1,
        unitAmountMinor: Number(bill.balance_minor),
        lineTotalMinor: -Number(bill.balance_minor),
      },
    ])
    await updateBillForWaiver(tx, {
      billId,
      waivedAt: toDatabaseTimestamp(waivedAt),
      waivedAmountMinor: Number(bill.balance_minor),
    })
    await createReceiptRecord(tx, {
      id: `receipt_${crypto.randomUUID()}`,
      billId,
      receiptNumber: createNumber('RCP'),
      receiptType: 'waiver',
      issuedAt: toDatabaseTimestamp(waivedAt),
      amountMinor: Number(bill.balance_minor),
      currencyCode: bill.currency_code,
      createdBy: actorId,
    })

    await writeAuditLog(tx, {
      eventType: 'billing.bill.waived',
      action: 'billing.bill.waive',
      actorId,
      resourceType: 'bill',
      resourceId: billId,
      summary: `Waived bill ${bill.bill_number}.`,
      correlationId,
      metadata: {
        waived_amount_minor: Number(bill.balance_minor),
        reason,
      },
    })
  })

  return toActionResult(billId, 'waived', 0)
}

export async function getInvoice(
  context: BillingServiceContext,
  actor: Pick<AuthenticatedUser, 'id' | 'roles'> | ScopeActor,
  invoiceId: string,
): Promise<InvoiceSummary> {
  const invoice = await findInvoiceById(context.database, invoiceId)

  if (!invoice) {
    throw new HttpError(404, 'NOT_FOUND', 'Invoice was not found.')
  }

  const bill = await getBillOrThrow(context.database, invoice.bill_id)
  assertBillReadScope(toScopeActor(actor), bill)

  return {
    id: invoice.id,
    invoice_number: invoice.invoice_number,
    status: invoice.status,
    issued_at: invoice.issued_at,
    total_minor: invoice.total_minor,
    currency: invoice.currency,
  }
}

export async function getReceipt(
  context: BillingServiceContext,
  actor: Pick<AuthenticatedUser, 'id' | 'roles'> | ScopeActor,
  receiptId: string,
): Promise<ReceiptSummary> {
  const receipt = await findReceiptById(context.database, receiptId)

  if (!receipt) {
    throw new HttpError(404, 'NOT_FOUND', 'Receipt was not found.')
  }

  const scopeActor = toScopeActor(actor)

  if (receipt.bill_id) {
    const bill = await getBillOrThrow(context.database, receipt.bill_id)
    assertBillReadScope(scopeActor, bill)
  } else if (receipt.payment_posting_id) {
    const relatedBills = await listScopedBillsForPaymentPosting(context.database, receipt.payment_posting_id)
    if (relatedBills.length === 0) {
      throw new HttpError(404, 'NOT_FOUND', 'Receipt was not found.')
    }
    for (const bill of relatedBills) {
      assertBillReadScope(scopeActor, bill)
    }
  }

  return {
    id: receipt.id,
    receipt_number: receipt.receipt_number,
    receipt_type: receipt.receipt_type,
    issued_at: receipt.issued_at,
    amount_minor: receipt.amount_minor,
    currency: receipt.currency,
  }
}

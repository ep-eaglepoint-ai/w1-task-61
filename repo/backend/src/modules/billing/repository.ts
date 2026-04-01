import type {
  BillDetail,
  BillLineSummary,
  BillSummary,
  BillingRunSummary,
  BillingScheduleSummary,
  InvoiceSummary,
  ReceiptSummary,
} from '@leaseops/shared'

import type { DatabaseExecutor } from '../../db/client.js'

export interface BillingScheduleRecord extends BillingScheduleSummary {}

export interface BillingScheduleScopedRecord extends BillingScheduleSummary {
  order_status: string | null
  order_created_by: string | null
  customer_created_by: string | null
}

export interface BillingRunRecord extends BillingRunSummary {}

export interface BillRecord {
  id: string
  bill_number: string
  schedule_id: string | null
  customer_id: string
  customer_name: string
  order_id: string | null
  order_number: string | null
  bill_type: BillDetail['bill_type']
  status: BillDetail['status']
  currency_code: string
  due_at: string
  generated_at: string
  issued_at: string | null
  closed_at: string | null
  waived_at: string | null
  subtotal_minor: number
  tax_minor: number
  penalty_minor: number
  total_minor: number
  amount_paid_minor: number
  amount_waived_minor: number
  balance_minor: number
  grace_period_days: number
  late_fee_rate_bps: number
  late_fee_minimum_minor: number
  source_bill_id: string | null
  generation_run_id: string | null
  order_status?: string | null
  order_created_by?: string | null
  customer_created_by?: string | null
  created_at: string
}

export interface BillSummaryRecord extends BillSummary {
  order_status: string | null
  order_created_by: string | null
  customer_created_by: string | null
}

export interface BillLineRecord extends BillLineSummary {
  metadata_json: string | null
}

export interface OrderBillingRecord {
  id: string
  order_number: string
  customer_id: string
  customer_name: string
  status: string
  currency_code: string
  pricing_total_minor: number
}

export interface InvoiceRecord extends InvoiceSummary {
  bill_id: string
}

export interface ReceiptRecord extends ReceiptSummary {
  bill_id: string | null
  payment_posting_id: string | null
}

function toInvoiceSummary(record: InvoiceRecord): InvoiceSummary {
  return {
    id: record.id,
    invoice_number: record.invoice_number,
    status: record.status,
    issued_at: record.issued_at,
    total_minor: record.total_minor,
    currency: record.currency,
  }
}

function toReceiptSummary(record: ReceiptRecord): ReceiptSummary {
  return {
    id: record.id,
    receipt_number: record.receipt_number,
    receipt_type: record.receipt_type,
    issued_at: record.issued_at,
    amount_minor: record.amount_minor,
    currency: record.currency,
  }
}

export function toBillSummary(record: Pick<BillSummaryRecord, 'id' | 'bill_number' | 'customer_id' | 'customer_name' | 'order_id' | 'order_number' | 'bill_type' | 'status' | 'due_at' | 'total_minor' | 'balance_minor' | 'currency' | 'invoice_number' | 'receipt_number' | 'created_at'>): BillSummary {
  return {
    id: record.id,
    bill_number: record.bill_number,
    customer_id: record.customer_id,
    customer_name: record.customer_name,
    order_id: record.order_id,
    order_number: record.order_number,
    bill_type: record.bill_type,
    status: record.status,
    due_at: record.due_at,
    total_minor: record.total_minor,
    balance_minor: record.balance_minor,
    currency: record.currency,
    invoice_number: record.invoice_number,
    receipt_number: record.receipt_number,
    created_at: record.created_at,
  }
}

export async function listBillingSchedules(database: DatabaseExecutor): Promise<BillingScheduleScopedRecord[]> {
  return database.query<BillingScheduleScopedRecord>(
    `SELECT
      billing_schedules.id,
      billing_schedules.customer_id,
      customers.display_name AS customer_name,
      customers.created_by AS customer_created_by,
      billing_schedules.order_id,
      orders.order_number,
      orders.status AS order_status,
      orders.created_by AS order_created_by,
      billing_schedules.schedule_type,
      billing_schedules.status,
      billing_schedules.amount_minor,
      billing_schedules.currency_code AS currency,
      billing_schedules.next_generation_at,
      billing_schedules.due_in_days,
      billing_schedules.grace_period_days,
      billing_schedules.late_fee_rate_bps,
      billing_schedules.late_fee_minimum_minor,
      billing_schedules.notes,
      billing_schedules.created_at
     FROM billing_schedules
     INNER JOIN customers ON customers.id = billing_schedules.customer_id
     INNER JOIN orders ON orders.id = billing_schedules.order_id
     ORDER BY billing_schedules.created_at DESC`,
  )
}

export async function findBillingScheduleByOrderId(database: DatabaseExecutor, orderId: string): Promise<BillingScheduleRecord | null> {
  const rows = await database.query<BillingScheduleRecord>(
    `SELECT
      billing_schedules.id,
      billing_schedules.customer_id,
      customers.display_name AS customer_name,
      billing_schedules.order_id,
      orders.order_number,
      billing_schedules.schedule_type,
      billing_schedules.status,
      billing_schedules.amount_minor,
      billing_schedules.currency_code AS currency,
      billing_schedules.next_generation_at,
      billing_schedules.due_in_days,
      billing_schedules.grace_period_days,
      billing_schedules.late_fee_rate_bps,
      billing_schedules.late_fee_minimum_minor,
      billing_schedules.notes,
      billing_schedules.created_at
     FROM billing_schedules
     INNER JOIN customers ON customers.id = billing_schedules.customer_id
     INNER JOIN orders ON orders.id = billing_schedules.order_id
     WHERE billing_schedules.order_id = ? AND billing_schedules.status = 'active'
     LIMIT 1`,
    [orderId],
  )

  return rows[0] ?? null
}

export async function createBillingScheduleRecord(
  database: DatabaseExecutor,
  input: {
    id: string
    customerId: string
    orderId: string
    scheduleType: string
    amountMinor: number
    currencyCode: string
    nextGenerationAt: string
    dueInDays: number
    gracePeriodDays: number
    lateFeeRateBps: number
    lateFeeMinimumMinor: number
    notes: string | null
    createdBy: string
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO billing_schedules (
      id,
      customer_id,
      order_id,
      schedule_type,
      status,
      amount_minor,
      currency_code,
      next_generation_at,
      due_in_days,
      grace_period_days,
      late_fee_rate_bps,
      late_fee_minimum_minor,
      notes,
      created_by
     ) VALUES (?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.customerId,
      input.orderId,
      input.scheduleType,
      input.amountMinor,
      input.currencyCode,
      input.nextGenerationAt,
      input.dueInDays,
      input.gracePeriodDays,
      input.lateFeeRateBps,
      input.lateFeeMinimumMinor,
      input.notes,
      input.createdBy,
    ],
  )
}

export async function listSchedulesDueForGeneration(
  database: DatabaseExecutor,
  asOf: string,
): Promise<BillingScheduleScopedRecord[]> {
  return database.query<BillingScheduleScopedRecord>(
    `SELECT
      billing_schedules.id,
      billing_schedules.customer_id,
      customers.display_name AS customer_name,
      customers.created_by AS customer_created_by,
      billing_schedules.order_id,
      orders.order_number,
      orders.status AS order_status,
      orders.created_by AS order_created_by,
      billing_schedules.schedule_type,
      billing_schedules.status,
      billing_schedules.amount_minor,
      billing_schedules.currency_code AS currency,
      billing_schedules.next_generation_at,
      billing_schedules.due_in_days,
      billing_schedules.grace_period_days,
      billing_schedules.late_fee_rate_bps,
      billing_schedules.late_fee_minimum_minor,
      billing_schedules.notes,
      billing_schedules.created_at
     FROM billing_schedules
     INNER JOIN customers ON customers.id = billing_schedules.customer_id
     INNER JOIN orders ON orders.id = billing_schedules.order_id
     WHERE billing_schedules.status = 'active'
       AND billing_schedules.next_generation_at <= ?
     ORDER BY billing_schedules.next_generation_at ASC`,
    [asOf],
  )
}

export async function advanceBillingSchedule(
  database: DatabaseExecutor,
  input: { scheduleId: string; nextGenerationAt: string },
): Promise<void> {
  await database.execute('UPDATE billing_schedules SET next_generation_at = ? WHERE id = ?', [input.nextGenerationAt, input.scheduleId])
}

export async function completeBillingSchedule(database: DatabaseExecutor, scheduleId: string): Promise<void> {
  await database.execute("UPDATE billing_schedules SET status = 'completed' WHERE id = ?", [scheduleId])
}

export async function createBillingRunRecord(
  database: DatabaseExecutor,
  input: {
    id: string
    runType: string
    status: string
    asOf: string
    generatedBillCount: number
    affectedScheduleCount: number
    note: string | null
    createdBy: string
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO bill_generation_runs (
      id,
      run_type,
      status,
      as_of,
      generated_bill_count,
      affected_schedule_count,
      note,
      created_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.runType,
      input.status,
      input.asOf,
      input.generatedBillCount,
      input.affectedScheduleCount,
      input.note,
      input.createdBy,
    ],
  )
}

export async function listBillingRuns(database: DatabaseExecutor): Promise<BillingRunSummary[]> {
  return database.query<BillingRunSummary>(
    `SELECT id, run_type, status, as_of, generated_bill_count, affected_schedule_count, note, created_at
     FROM bill_generation_runs
     ORDER BY created_at DESC`,
  )
}

export async function updateBillingRunRecord(
  database: DatabaseExecutor,
  input: {
    id: string
    status: string
    generatedBillCount: number
    affectedScheduleCount: number
    note: string | null
  },
): Promise<void> {
  await database.execute(
    `UPDATE bill_generation_runs
     SET status = ?,
         generated_bill_count = ?,
         affected_schedule_count = ?,
         note = ?
     WHERE id = ?`,
    [input.status, input.generatedBillCount, input.affectedScheduleCount, input.note, input.id],
  )
}

export async function createBillRecord(
  database: DatabaseExecutor,
  input: {
    id: string
    billNumber: string
    scheduleId: string | null
    customerId: string
    orderId: string | null
    billType: string
    status: string
    currencyCode: string
    dueAt: string
    generatedAt: string
    subtotalMinor: number
    taxMinor: number
    penaltyMinor: number
    totalMinor: number
    balanceMinor: number
    gracePeriodDays: number
    lateFeeRateBps: number
    lateFeeMinimumMinor: number
    sourceBillId: string | null
    generationRunId: string | null
    createdBy: string
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO bills (
      id,
      bill_number,
      schedule_id,
      customer_id,
      order_id,
      bill_type,
      status,
      currency_code,
      due_at,
      generated_at,
      subtotal_minor,
      tax_minor,
      penalty_minor,
      total_minor,
      balance_minor,
      grace_period_days,
      late_fee_rate_bps,
      late_fee_minimum_minor,
      source_bill_id,
      generation_run_id,
      created_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.billNumber,
      input.scheduleId,
      input.customerId,
      input.orderId,
      input.billType,
      input.status,
      input.currencyCode,
      input.dueAt,
      input.generatedAt,
      input.subtotalMinor,
      input.taxMinor,
      input.penaltyMinor,
      input.totalMinor,
      input.balanceMinor,
      input.gracePeriodDays,
      input.lateFeeRateBps,
      input.lateFeeMinimumMinor,
      input.sourceBillId,
      input.generationRunId,
      input.createdBy,
    ],
  )
}

export async function createBillLines(
  database: DatabaseExecutor,
  lines: Array<{
    billId: string
    lineType: string
    description: string
    quantity: number
    unitAmountMinor: number
    lineTotalMinor: number
    metadataJson?: string | null
  }>,
): Promise<void> {
  for (const line of lines) {
    await database.execute(
      `INSERT INTO bill_lines (bill_id, line_type, description, quantity, unit_amount_minor, line_total_minor, metadata_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [line.billId, line.lineType, line.description, line.quantity, line.unitAmountMinor, line.lineTotalMinor, line.metadataJson ?? null],
    )
  }
}

export async function markBillsOverdue(database: DatabaseExecutor, asOf: string): Promise<void> {
  await database.execute(
    `UPDATE bills
     SET status = 'overdue'
     WHERE status IN ('issued', 'partially_paid')
       AND balance_minor > 0
       AND DATE_ADD(due_at, INTERVAL grace_period_days DAY) < ?`,
    [asOf],
  )
}

export async function listBillSummaryRecords(database: DatabaseExecutor): Promise<BillSummaryRecord[]> {
  return database.query<BillSummaryRecord>(
    `SELECT
      bills.id,
      bills.bill_number,
      bills.customer_id,
      customers.display_name AS customer_name,
      customers.created_by AS customer_created_by,
      bills.order_id,
      orders.order_number,
      orders.status AS order_status,
      orders.created_by AS order_created_by,
      bills.bill_type,
      bills.status,
      bills.due_at,
      bills.total_minor,
      bills.balance_minor,
      bills.currency_code AS currency,
      invoices.invoice_number,
      receipts.receipt_number,
      bills.created_at
     FROM bills
     INNER JOIN customers ON customers.id = bills.customer_id
     LEFT JOIN orders ON orders.id = bills.order_id
     LEFT JOIN invoices ON invoices.bill_id = bills.id
     LEFT JOIN receipts ON receipts.bill_id = bills.id
     ORDER BY bills.created_at DESC`,
  )
}

export async function findBillById(database: DatabaseExecutor, billId: string): Promise<BillRecord | null> {
  const rows = await database.query<BillRecord>(
    `SELECT
      bills.id,
      bills.bill_number,
      bills.schedule_id,
      bills.customer_id,
      customers.display_name AS customer_name,
      customers.created_by AS customer_created_by,
      bills.order_id,
      orders.order_number,
      orders.status AS order_status,
      orders.created_by AS order_created_by,
      bills.bill_type,
      bills.status,
      bills.currency_code,
      bills.due_at,
      bills.generated_at,
      bills.issued_at,
      bills.closed_at,
      bills.waived_at,
      bills.subtotal_minor,
      bills.tax_minor,
      bills.penalty_minor,
      bills.total_minor,
      bills.amount_paid_minor,
      bills.amount_waived_minor,
      bills.balance_minor,
      bills.grace_period_days,
      bills.late_fee_rate_bps,
      bills.late_fee_minimum_minor,
      bills.source_bill_id,
      bills.generation_run_id,
      bills.created_at
     FROM bills
     INNER JOIN customers ON customers.id = bills.customer_id
     LEFT JOIN orders ON orders.id = bills.order_id
     WHERE bills.id = ?
     LIMIT 1`,
    [billId],
  )

  return rows[0] ?? null
}

export async function listBillLines(database: DatabaseExecutor, billId: string): Promise<BillLineSummary[]> {
  return database.query<BillLineSummary>(
    `SELECT id, line_type, description, quantity, unit_amount_minor, line_total_minor
     FROM bill_lines
     WHERE bill_id = ?
     ORDER BY id ASC`,
    [billId],
  )
}

export async function updateBillForIssue(
  database: DatabaseExecutor,
  input: { billId: string; issuedAt: string },
): Promise<void> {
  await database.execute("UPDATE bills SET status = 'issued', issued_at = ? WHERE id = ?", [input.issuedAt, input.billId])
}

export async function updateBillForPenalty(database: DatabaseExecutor, billId: string): Promise<void> {
  await database.execute("UPDATE bills SET status = 'penalized' WHERE id = ?", [billId])
}

export async function updateBillForWaiver(
  database: DatabaseExecutor,
  input: { billId: string; waivedAt: string; waivedAmountMinor: number },
): Promise<void> {
  await database.execute(
    `UPDATE bills
     SET status = 'waived',
         waived_at = ?,
         closed_at = ?,
         amount_waived_minor = ?,
         balance_minor = 0
     WHERE id = ?`,
    [input.waivedAt, input.waivedAt, input.waivedAmountMinor, input.billId],
  )
}

export async function findOpenPenaltyBillBySourceBillId(database: DatabaseExecutor, sourceBillId: string): Promise<BillRecord | null> {
  const rows = await database.query<BillRecord>(
    `SELECT
      bills.id,
      bills.bill_number,
      bills.schedule_id,
      bills.customer_id,
      customers.display_name AS customer_name,
      bills.order_id,
      orders.order_number,
      bills.bill_type,
      bills.status,
      bills.currency_code,
      bills.due_at,
      bills.generated_at,
      bills.issued_at,
      bills.closed_at,
      bills.waived_at,
      bills.subtotal_minor,
      bills.tax_minor,
      bills.penalty_minor,
      bills.total_minor,
      bills.amount_paid_minor,
      bills.amount_waived_minor,
      bills.balance_minor,
      bills.grace_period_days,
      bills.late_fee_rate_bps,
      bills.late_fee_minimum_minor,
      bills.source_bill_id,
      bills.generation_run_id,
      bills.created_at
     FROM bills
     INNER JOIN customers ON customers.id = bills.customer_id
     LEFT JOIN orders ON orders.id = bills.order_id
     WHERE bills.source_bill_id = ? AND bills.bill_type = 'penalty' AND bills.status != 'waived'
     LIMIT 1`,
    [sourceBillId],
  )

  return rows[0] ?? null
}

export async function listBillsDueForPenalty(database: DatabaseExecutor, asOf: string): Promise<BillRecord[]> {
  return database.query<BillRecord>(
    `SELECT
      bills.id,
      bills.bill_number,
      bills.schedule_id,
      bills.customer_id,
      customers.display_name AS customer_name,
      bills.order_id,
      orders.order_number,
      bills.bill_type,
      bills.status,
      bills.currency_code,
      bills.due_at,
      bills.generated_at,
      bills.issued_at,
      bills.closed_at,
      bills.waived_at,
      bills.subtotal_minor,
      bills.tax_minor,
      bills.penalty_minor,
      bills.total_minor,
      bills.amount_paid_minor,
      bills.amount_waived_minor,
      bills.balance_minor,
      bills.grace_period_days,
      bills.late_fee_rate_bps,
      bills.late_fee_minimum_minor,
      bills.source_bill_id,
      bills.generation_run_id,
      bills.created_at
     FROM bills
     INNER JOIN customers ON customers.id = bills.customer_id
     LEFT JOIN orders ON orders.id = bills.order_id
     WHERE bills.bill_type IN ('recurring', 'supplemental')
       AND bills.status IN ('issued', 'partially_paid', 'overdue', 'penalized')
       AND bills.balance_minor > 0
       AND DATE_ADD(bills.due_at, INTERVAL bills.grace_period_days DAY) < ?
     ORDER BY bills.due_at ASC`,
    [asOf],
  )
}

export async function createInvoiceRecord(
  database: DatabaseExecutor,
  input: {
    id: string
    billId: string
    invoiceNumber: string
    issuedAt: string
    totalMinor: number
    currencyCode: string
    createdBy: string
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO invoices (id, bill_id, invoice_number, status, issued_at, total_minor, currency_code, created_by)
     VALUES (?, ?, ?, 'issued', ?, ?, ?, ?)`,
    [input.id, input.billId, input.invoiceNumber, input.issuedAt, input.totalMinor, input.currencyCode, input.createdBy],
  )
}

export async function findInvoiceByBillId(database: DatabaseExecutor, billId: string): Promise<InvoiceSummary | null> {
  const rows = await database.query<InvoiceRecord>(
    `SELECT id, bill_id, invoice_number, status, issued_at, total_minor, currency_code AS currency
     FROM invoices
     WHERE bill_id = ?
     LIMIT 1`,
    [billId],
  )

  return rows[0] ? toInvoiceSummary(rows[0]) : null
}

export async function findInvoiceById(database: DatabaseExecutor, invoiceId: string): Promise<InvoiceRecord | null> {
  const rows = await database.query<InvoiceRecord>(
    `SELECT id, bill_id, invoice_number, status, issued_at, total_minor, currency_code AS currency
     FROM invoices
     WHERE id = ?
     LIMIT 1`,
    [invoiceId],
  )

  return rows[0] ?? null
}

export async function createReceiptRecord(
  database: DatabaseExecutor,
  input: {
    id: string
    billId: string | null
    paymentPostingId?: string | null
    receiptNumber: string
    receiptType: 'waiver' | 'payment'
    issuedAt: string
    amountMinor: number
    currencyCode: string
    createdBy: string
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO receipts (id, bill_id, payment_posting_id, receipt_number, receipt_type, issued_at, amount_minor, currency_code, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.billId,
      input.paymentPostingId ?? null,
      input.receiptNumber,
      input.receiptType,
      input.issuedAt,
      input.amountMinor,
      input.currencyCode,
      input.createdBy,
    ],
  )
}

export async function findReceiptByBillId(database: DatabaseExecutor, billId: string): Promise<ReceiptSummary | null> {
  const rows = await database.query<ReceiptRecord>(
    `SELECT id, bill_id, payment_posting_id, receipt_number, receipt_type, issued_at, amount_minor, currency_code AS currency
     FROM receipts
     WHERE bill_id = ? AND receipt_type = 'waiver'
     LIMIT 1`,
    [billId],
  )

  return rows[0] ? toReceiptSummary(rows[0]) : null
}

export async function findReceiptByPostingId(database: DatabaseExecutor, postingId: string): Promise<ReceiptSummary | null> {
  const rows = await database.query<ReceiptRecord>(
    `SELECT id, bill_id, payment_posting_id, receipt_number, receipt_type, issued_at, amount_minor, currency_code AS currency
     FROM receipts
     WHERE payment_posting_id = ? AND receipt_type = 'payment'
     LIMIT 1`,
    [postingId],
  )

  return rows[0] ? toReceiptSummary(rows[0]) : null
}

export async function findReceiptById(database: DatabaseExecutor, receiptId: string): Promise<ReceiptRecord | null> {
  const rows = await database.query<ReceiptRecord>(
    `SELECT id, bill_id, payment_posting_id, receipt_number, receipt_type, issued_at, amount_minor, currency_code AS currency
     FROM receipts
     WHERE id = ?
     LIMIT 1`,
    [receiptId],
  )

  return rows[0] ?? null
}

export async function listScopedBillsForPaymentPosting(database: DatabaseExecutor, paymentPostingId: string): Promise<BillRecord[]> {
  return database.query<BillRecord>(
    `SELECT
      bills.id,
      bills.bill_number,
      bills.schedule_id,
      bills.customer_id,
      customers.display_name AS customer_name,
      customers.created_by AS customer_created_by,
      bills.order_id,
      orders.order_number,
      orders.status AS order_status,
      orders.created_by AS order_created_by,
      bills.bill_type,
      bills.status,
      bills.currency_code,
      bills.due_at,
      bills.generated_at,
      bills.issued_at,
      bills.closed_at,
      bills.waived_at,
      bills.subtotal_minor,
      bills.tax_minor,
      bills.penalty_minor,
      bills.total_minor,
      bills.amount_paid_minor,
      bills.amount_waived_minor,
      bills.balance_minor,
      bills.grace_period_days,
      bills.late_fee_rate_bps,
      bills.late_fee_minimum_minor,
      bills.source_bill_id,
      bills.generation_run_id,
      bills.created_at
     FROM payment_allocations
     INNER JOIN bills ON bills.id = payment_allocations.bill_id
     INNER JOIN customers ON customers.id = bills.customer_id
     LEFT JOIN orders ON orders.id = bills.order_id
     WHERE payment_allocations.payment_posting_id = ?
     ORDER BY payment_allocations.id ASC`,
    [paymentPostingId],
  )
}

export async function findOrderBillingRecord(database: DatabaseExecutor, orderId: string): Promise<OrderBillingRecord | null> {
  const rows = await database.query<OrderBillingRecord>(
    `SELECT
      orders.id,
      orders.order_number,
      orders.customer_id,
      customers.display_name AS customer_name,
      orders.status,
      orders.currency_code,
      orders.total_minor AS pricing_total_minor
     FROM orders
     INNER JOIN customers ON customers.id = orders.customer_id
     WHERE orders.id = ?
     LIMIT 1`,
    [orderId],
  )

  return rows[0] ?? null
}

export async function findBillsByIds(database: DatabaseExecutor, billIds: string[]): Promise<BillRecord[]> {
  if (billIds.length === 0) {
    return []
  }

  const placeholders = billIds.map(() => '?').join(', ')

  return database.query<BillRecord>(
    `SELECT
      bills.id,
      bills.bill_number,
      bills.schedule_id,
      bills.customer_id,
      customers.display_name AS customer_name,
      bills.order_id,
      orders.order_number,
      bills.bill_type,
      bills.status,
      bills.currency_code,
      bills.due_at,
      bills.generated_at,
      bills.issued_at,
      bills.closed_at,
      bills.waived_at,
      bills.subtotal_minor,
      bills.tax_minor,
      bills.penalty_minor,
      bills.total_minor,
      bills.amount_paid_minor,
      bills.amount_waived_minor,
      bills.balance_minor,
      bills.grace_period_days,
      bills.late_fee_rate_bps,
      bills.late_fee_minimum_minor,
      bills.source_bill_id,
      bills.generation_run_id,
      bills.created_at
     FROM bills
     INNER JOIN customers ON customers.id = bills.customer_id
     LEFT JOIN orders ON orders.id = bills.order_id
     WHERE bills.id IN (${placeholders})`,
    billIds,
  )
}

export async function applyBillPayment(
  database: DatabaseExecutor,
  input: { billId: string; amountPaidMinor: number; balanceMinor: number; status: string; closedAt?: string | null },
): Promise<void> {
  await database.execute(
    `UPDATE bills
     SET amount_paid_minor = ?,
         balance_minor = ?,
         status = ?,
         closed_at = COALESCE(?, closed_at)
     WHERE id = ?`,
    [input.amountPaidMinor, input.balanceMinor, input.status, input.closedAt ?? null, input.billId],
  )
}

export async function buildBillDetail(database: DatabaseExecutor, bill: BillRecord): Promise<BillDetail> {
  const [lines, invoice, receipt] = await Promise.all([
    listBillLines(database, bill.id),
    findInvoiceByBillId(database, bill.id),
    findReceiptByBillId(database, bill.id),
  ])

  return {
    id: bill.id,
    bill_number: bill.bill_number,
    schedule_id: bill.schedule_id,
    customer_id: bill.customer_id,
    customer_name: bill.customer_name,
    order_id: bill.order_id,
    order_number: bill.order_number,
    bill_type: bill.bill_type,
    status: bill.status,
    due_at: bill.due_at,
    generated_at: bill.generated_at,
    issued_at: bill.issued_at,
    closed_at: bill.closed_at,
    waived_at: bill.waived_at,
    currency: bill.currency_code,
    subtotal_minor: bill.subtotal_minor,
    tax_minor: bill.tax_minor,
    penalty_minor: bill.penalty_minor,
    total_minor: bill.total_minor,
    amount_paid_minor: bill.amount_paid_minor,
    amount_waived_minor: bill.amount_waived_minor,
    balance_minor: bill.balance_minor,
    source_bill_id: bill.source_bill_id,
    generation_run_id: bill.generation_run_id,
    lines,
    invoice,
    receipt,
    created_at: bill.created_at,
  }
}

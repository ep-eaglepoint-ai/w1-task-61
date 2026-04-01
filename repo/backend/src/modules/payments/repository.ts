import type {
  FundLedgerEntrySummary,
  PaymentAllocationSummary,
  PaymentPostingSummary,
  ReconciliationRunDetail,
  ReconciliationRunItemSummary,
  ReconciliationRunSummary,
  StatementImportSummary,
} from '@leaseops/shared'

import type { DatabaseExecutor } from '../../db/client.js'

export interface PaymentPostingRecord extends PaymentPostingSummary {
  transaction_id: string | null
  notes: string | null
}

export interface StatementImportRecord extends StatementImportSummary {}

export async function findPaymentReference(
  database: DatabaseExecutor,
  paymentReference: string,
): Promise<{ payment_posting_id: string } | null> {
  const rows = await database.query<{ payment_posting_id: string }>(
    'SELECT payment_posting_id FROM payment_references WHERE payment_reference = ? LIMIT 1',
    [paymentReference],
  )

  return rows[0] ?? null
}

export async function createPaymentPostingRecord(
  database: DatabaseExecutor,
  input: {
    id: string
    customerId: string
    paymentMethod: string
    source: string
    paymentReference: string
    transactionId: string | null
    amountMinor: number
    currencyCode: string
    status: string
    postedAt: string
    notes: string | null
    createdBy: string
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO payment_postings (
      id,
      customer_id,
      payment_method,
      source,
      payment_reference,
      transaction_id,
      amount_minor,
      currency_code,
      status,
      posted_at,
      notes,
      created_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.customerId,
      input.paymentMethod,
      input.source,
      input.paymentReference,
      input.transactionId,
      input.amountMinor,
      input.currencyCode,
      input.status,
      input.postedAt,
      input.notes,
      input.createdBy,
    ],
  )
}

export async function createPaymentReferenceRecord(
  database: DatabaseExecutor,
  input: { paymentReference: string; paymentPostingId: string; source: string },
): Promise<void> {
  await database.execute(
    'INSERT INTO payment_references (payment_reference, payment_posting_id, source) VALUES (?, ?, ?)',
    [input.paymentReference, input.paymentPostingId, input.source],
  )
}

export async function createPaymentAllocations(
  database: DatabaseExecutor,
  allocations: Array<{ paymentPostingId: string; billId: string; allocatedMinor: number }>,
): Promise<void> {
  for (const allocation of allocations) {
    await database.execute(
      'INSERT INTO payment_allocations (payment_posting_id, bill_id, allocated_minor) VALUES (?, ?, ?)',
      [allocation.paymentPostingId, allocation.billId, allocation.allocatedMinor],
    )
  }
}

export async function createFundLedgerEntry(
  database: DatabaseExecutor,
  input: {
    id: string
    entryType: string
    direction: string
    customerId: string
    billId: string | null
    paymentPostingId: string | null
    amountMinor: number
    currencyCode: string
    referenceText: string
    createdBy: string
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO fund_ledger_entries (
      id,
      entry_type,
      direction,
      customer_id,
      bill_id,
      payment_posting_id,
      amount_minor,
      currency_code,
      reference_text,
      created_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.entryType,
      input.direction,
      input.customerId,
      input.billId,
      input.paymentPostingId,
      input.amountMinor,
      input.currencyCode,
      input.referenceText,
      input.createdBy,
    ],
  )
}

export async function listPaymentAllocations(
  database: DatabaseExecutor,
  paymentPostingId: string,
): Promise<PaymentAllocationSummary[]> {
  return database.query<PaymentAllocationSummary>(
    `SELECT payment_allocations.id, payment_allocations.bill_id, bills.bill_number, payment_allocations.allocated_minor
     FROM payment_allocations
     INNER JOIN bills ON bills.id = payment_allocations.bill_id
     WHERE payment_allocations.payment_posting_id = ?
     ORDER BY payment_allocations.id ASC`,
    [paymentPostingId],
  )
}

export async function listPaymentPostings(database: DatabaseExecutor): Promise<PaymentPostingSummary[]> {
  const rows = await database.query<PaymentPostingRecord>(
    `SELECT
      payment_postings.id,
      payment_postings.customer_id,
      customers.display_name AS customer_name,
      payment_postings.payment_method,
      payment_postings.source,
      payment_postings.payment_reference,
      payment_postings.amount_minor,
      payment_postings.currency_code AS currency,
      payment_postings.status,
      payment_postings.posted_at,
      receipts.receipt_number,
      payment_postings.created_at,
      payment_postings.transaction_id,
      payment_postings.notes
     FROM payment_postings
     INNER JOIN customers ON customers.id = payment_postings.customer_id
     LEFT JOIN receipts ON receipts.payment_posting_id = payment_postings.id AND receipts.receipt_type = 'payment'
     ORDER BY payment_postings.created_at DESC`,
  )

  return Promise.all(
    rows.map(async (row) => ({
      id: row.id,
      customer_id: row.customer_id,
      customer_name: row.customer_name,
      payment_method: row.payment_method,
      source: row.source,
      payment_reference: row.payment_reference,
      amount_minor: row.amount_minor,
      currency: row.currency,
      status: row.status,
      posted_at: row.posted_at,
      receipt_number: row.receipt_number,
      created_at: row.created_at,
      allocations: await listPaymentAllocations(database, row.id),
    })),
  )
}

export async function createStatementImportRecord(
  database: DatabaseExecutor,
  input: {
    id: string
    statementLabel: string
    parserProfile: string
    rowCount: number
    validRowCount: number
    invalidRowCount: number
    createdBy: string
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO wechat_statement_imports (
      id,
      statement_label,
      parser_profile,
      row_count,
      valid_row_count,
      invalid_row_count,
      created_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.statementLabel,
      input.parserProfile,
      input.rowCount,
      input.validRowCount,
      input.invalidRowCount,
      input.createdBy,
    ],
  )
}

export async function createStatementRows(
  database: DatabaseExecutor,
  rows: Array<{
    statementImportId: string
    paymentReference: string
    amountMinor: number
    currencyCode: string
    postedAt: string
    rawDescription: string | null
    rowStatus: 'valid' | 'invalid'
    invalidReason: string | null
  }>,
): Promise<void> {
  for (const row of rows) {
    await database.execute(
      `INSERT INTO wechat_statement_rows (
        statement_import_id,
        payment_reference,
        amount_minor,
        currency_code,
        posted_at,
        raw_description,
        row_status,
        invalid_reason
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        row.statementImportId,
        row.paymentReference,
        row.amountMinor,
        row.currencyCode,
        row.postedAt,
        row.rawDescription,
        row.rowStatus,
        row.invalidReason,
      ],
    )
  }
}

export async function listStatementImports(database: DatabaseExecutor): Promise<StatementImportSummary[]> {
  return database.query<StatementImportSummary>(
    `SELECT id, statement_label, parser_profile, row_count, valid_row_count, invalid_row_count, created_at
     FROM wechat_statement_imports
     ORDER BY created_at DESC`,
  )
}

export async function getStatementImportRows(
  database: DatabaseExecutor,
  statementImportId: string,
): Promise<Array<{ payment_reference: string; amount_minor: number; currency_code: string; row_status: string; invalid_reason: string | null }>> {
  return database.query(
    `SELECT payment_reference, amount_minor, currency_code, row_status, invalid_reason
     FROM wechat_statement_rows
     WHERE statement_import_id = ?
     ORDER BY id ASC`,
    [statementImportId],
  )
}

export async function createReconciliationRunRecord(
  database: DatabaseExecutor,
  input: {
    id: string
    status: string
    statementImportId: string | null
    windowStartAt: string | null
    windowEndAt: string | null
    matchedCount: number
    duplicateCount: number
    unmatchedInternalCount: number
    unmatchedExternalCount: number
    invalidRecordCount: number
    createdBy: string
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO reconciliation_runs (
      id,
      status,
      statement_import_id,
      window_start_at,
      window_end_at,
      matched_count,
      duplicate_count,
      unmatched_internal_count,
      unmatched_external_count,
      invalid_record_count,
      created_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.status,
      input.statementImportId,
      input.windowStartAt,
      input.windowEndAt,
      input.matchedCount,
      input.duplicateCount,
      input.unmatchedInternalCount,
      input.unmatchedExternalCount,
      input.invalidRecordCount,
      input.createdBy,
    ],
  )
}

export async function createReconciliationRunItems(
  database: DatabaseExecutor,
  items: Array<{
    reconciliationRunId: string
    outcome: string
    paymentReference: string
    amountMinor: number
    currencyCode: string
    detail: string | null
  }>,
): Promise<void> {
  for (const item of items) {
    await database.execute(
      `INSERT INTO reconciliation_run_items (
        reconciliation_run_id,
        outcome,
        payment_reference,
        amount_minor,
        currency_code,
        detail
       ) VALUES (?, ?, ?, ?, ?, ?)`,
      [item.reconciliationRunId, item.outcome, item.paymentReference, item.amountMinor, item.currencyCode, item.detail],
    )
  }
}

export async function listReconciliationRuns(database: DatabaseExecutor): Promise<ReconciliationRunSummary[]> {
  return database.query<ReconciliationRunSummary>(
    `SELECT
      reconciliation_runs.id,
      reconciliation_runs.status,
      reconciliation_runs.statement_import_id,
      wechat_statement_imports.statement_label,
      reconciliation_runs.matched_count,
      reconciliation_runs.duplicate_count,
      reconciliation_runs.unmatched_internal_count,
      reconciliation_runs.unmatched_external_count,
      reconciliation_runs.invalid_record_count,
      reconciliation_runs.created_at
     FROM reconciliation_runs
     LEFT JOIN wechat_statement_imports ON wechat_statement_imports.id = reconciliation_runs.statement_import_id
     ORDER BY reconciliation_runs.created_at DESC`,
  )
}

export async function findReconciliationRunById(database: DatabaseExecutor, runId: string): Promise<ReconciliationRunSummary | null> {
  const rows = await database.query<ReconciliationRunSummary>(
    `SELECT
      reconciliation_runs.id,
      reconciliation_runs.status,
      reconciliation_runs.statement_import_id,
      wechat_statement_imports.statement_label,
      reconciliation_runs.matched_count,
      reconciliation_runs.duplicate_count,
      reconciliation_runs.unmatched_internal_count,
      reconciliation_runs.unmatched_external_count,
      reconciliation_runs.invalid_record_count,
      reconciliation_runs.created_at
     FROM reconciliation_runs
     LEFT JOIN wechat_statement_imports ON wechat_statement_imports.id = reconciliation_runs.statement_import_id
     WHERE reconciliation_runs.id = ?
     LIMIT 1`,
    [runId],
  )

  return rows[0] ?? null
}

export async function listReconciliationRunItems(database: DatabaseExecutor, runId: string): Promise<ReconciliationRunItemSummary[]> {
  return database.query<ReconciliationRunItemSummary>(
    `SELECT id, outcome, payment_reference, amount_minor, currency_code AS currency, detail
     FROM reconciliation_run_items
     WHERE reconciliation_run_id = ?
     ORDER BY id ASC`,
    [runId],
  )
}

export async function buildReconciliationRunDetail(
  database: DatabaseExecutor,
  runId: string,
): Promise<ReconciliationRunDetail | null> {
  const run = await findReconciliationRunById(database, runId)

  if (!run) {
    return null
  }

  return {
    ...run,
    items: await listReconciliationRunItems(database, runId),
  }
}

export async function listFundLedgerEntries(database: DatabaseExecutor): Promise<FundLedgerEntrySummary[]> {
  return database.query<FundLedgerEntrySummary>(
    `SELECT
      fund_ledger_entries.id,
      fund_ledger_entries.entry_type,
      fund_ledger_entries.direction,
      fund_ledger_entries.customer_id,
      customers.display_name AS customer_name,
      fund_ledger_entries.bill_id,
      bills.bill_number,
      fund_ledger_entries.payment_posting_id,
      fund_ledger_entries.amount_minor,
      fund_ledger_entries.currency_code AS currency,
      fund_ledger_entries.created_at
     FROM fund_ledger_entries
     INNER JOIN customers ON customers.id = fund_ledger_entries.customer_id
     LEFT JOIN bills ON bills.id = fund_ledger_entries.bill_id
     ORDER BY fund_ledger_entries.created_at DESC
     LIMIT 50`,
  )
}

export async function listWeChatPostingsInWindow(
  database: DatabaseExecutor,
  startAt: string | null,
  endAt: string | null,
): Promise<Array<{ payment_reference: string; amount_minor: number; currency: string }>> {
  if (!startAt || !endAt) {
    return database.query(
      `SELECT payment_reference, amount_minor, currency_code AS currency
       FROM payment_postings
       WHERE source = 'wechat_notification'`,
    )
  }

  return database.query(
    `SELECT payment_reference, amount_minor, currency_code AS currency
     FROM payment_postings
     WHERE source = 'wechat_notification'
       AND posted_at BETWEEN ? AND ?`,
    [startAt, endAt],
  )
}

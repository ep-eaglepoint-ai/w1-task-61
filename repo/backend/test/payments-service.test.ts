import { describe, expect, it } from 'vitest'

import {
  importWeChatStatement,
  ingestWeChatNotification,
  listPayments,
  postOfflinePayment,
  runReconciliation,
} from '../src/modules/payments/service.js'

class FakePaymentsDatabase {
  customers = new Map<string, Record<string, unknown>>([
    ['customer_seed_1', { id: 'customer_seed_1', display_name: 'Alex Morgan', customer_number: 'CUS-1', company_name: null, email_masked: null, phone_masked: null, notes: null, created_at: '2026-04-01 00:00:00' }],
  ])

  bills: Array<Record<string, unknown>> = [
    {
      id: 'bill_seed_1',
      bill_number: 'BIL-SEED-1',
      schedule_id: 'schedule_1',
      customer_id: 'customer_seed_1',
      order_id: 'order_seed_1',
      bill_type: 'recurring',
      status: 'issued',
      currency_code: 'USD',
      due_at: '2026-04-08 00:00:00',
      generated_at: '2026-04-01 00:05:00',
      issued_at: '2026-04-01 08:00:00',
      closed_at: null,
      waived_at: null,
      subtotal_minor: 19440,
      tax_minor: 0,
      penalty_minor: 0,
      total_minor: 19440,
      amount_paid_minor: 0,
      amount_waived_minor: 0,
      balance_minor: 19440,
      grace_period_days: 5,
      late_fee_rate_bps: 150,
      late_fee_minimum_minor: 500,
      source_bill_id: null,
      generation_run_id: 'run_1',
      created_at: '2026-04-01 00:05:00',
    },
    {
      id: 'bill_seed_2',
      bill_number: 'BIL-SEED-2',
      schedule_id: 'schedule_2',
      customer_id: 'customer_seed_1',
      order_id: 'order_seed_2',
      bill_type: 'recurring',
      status: 'issued',
      currency_code: 'USD',
      due_at: '2026-04-08 00:00:00',
      generated_at: '2026-04-01 00:05:00',
      issued_at: '2026-04-01 08:00:00',
      closed_at: null,
      waived_at: null,
      subtotal_minor: 1000,
      tax_minor: 0,
      penalty_minor: 0,
      total_minor: 1000,
      amount_paid_minor: 0,
      amount_waived_minor: 0,
      balance_minor: 1000,
      grace_period_days: 5,
      late_fee_rate_bps: 150,
      late_fee_minimum_minor: 500,
      source_bill_id: null,
      generation_run_id: 'run_2',
      created_at: '2026-04-01 00:05:00',
    },
  ]

  paymentPostings: Array<Record<string, unknown>> = []
  paymentReferences: Array<Record<string, unknown>> = []
  paymentAllocations: Array<Record<string, unknown>> = []
  fundLedger: Array<Record<string, unknown>> = []
  receipts: Array<Record<string, unknown>> = []
  statementImports: Array<Record<string, unknown>> = []
  statementRows: Array<Record<string, unknown>> = []
  reconciliationRuns: Array<Record<string, unknown>> = []
  reconciliationItems: Array<Record<string, unknown>> = []
  allocationId = 1
  itemId = 1

  async query<T>(sql: string, values: unknown[] = []): Promise<T[]> {
    if (sql.includes('FROM customers') && sql.includes('WHERE id = ?')) {
      const record = this.customers.get(values[0] as string)
      return record ? ([record] as T[]) : []
    }

    if (sql.includes('FROM bills') && sql.includes('WHERE bills.id IN')) {
      const ids = values as string[]
      return this.bills
        .filter((bill) => ids.includes(bill.id as string))
        .map((bill) => this.toBillRow(bill)) as T[]
    }

    if (sql.includes('FROM payment_references')) {
      const record = this.paymentReferences.find((entry) => entry.payment_reference === values[0])
      return record ? ([record] as T[]) : []
    }

    if (sql.includes('FROM payment_allocations')) {
      return this.paymentAllocations
        .filter((entry) => entry.payment_posting_id === values[0])
        .map((entry) => ({
          id: entry.id,
          bill_id: entry.bill_id,
          bill_number: this.bills.find((bill) => bill.id === entry.bill_id)?.bill_number,
          allocated_minor: entry.allocated_minor,
        })) as T[]
    }

    if (sql.includes('FROM payment_postings')) {
      return this.paymentPostings
        .map((posting) => ({
          ...posting,
          customer_name: this.customers.get(posting.customer_id as string)?.display_name,
          receipt_number: this.receipts.find((receipt) => receipt.payment_posting_id === posting.id)?.receipt_number ?? null,
        })) as T[]
    }

    if (sql.includes('FROM wechat_statement_imports')) {
      return [...this.statementImports].reverse() as T[]
    }

    if (sql.includes('FROM wechat_statement_rows')) {
      return this.statementRows.filter((row) => row.statement_import_id === values[0]) as T[]
    }

    if (sql.includes('FROM reconciliation_runs') && sql.includes('WHERE reconciliation_runs.id = ?')) {
      const run = this.reconciliationRuns.find((entry) => entry.id === values[0])
      return run ? ([run] as T[]) : []
    }

    if (sql.includes('FROM reconciliation_run_items')) {
      return this.reconciliationItems.filter((item) => item.reconciliation_run_id === values[0]) as T[]
    }

    if (sql.includes('FROM reconciliation_runs')) {
      return [...this.reconciliationRuns].reverse() as T[]
    }

    if (sql.includes('FROM fund_ledger_entries')) {
      return this.fundLedger
        .map((entry) => ({
          ...entry,
          customer_name: this.customers.get(entry.customer_id as string)?.display_name,
          bill_number: entry.bill_id ? this.bills.find((bill) => bill.id === entry.bill_id)?.bill_number : null,
        })) as T[]
    }

    if (sql.includes("WHERE source = 'wechat_notification'")) {
      const [startAt, endAt] = values
      return this.paymentPostings
        .filter((posting) => posting.source === 'wechat_notification')
        .filter((posting) => {
          if (!startAt || !endAt) {
            return true
          }

          const ts = new Date(posting.posted_at as string).getTime()
          return ts >= new Date(startAt as string).getTime() && ts <= new Date(endAt as string).getTime()
        })
        .map((posting) => ({
          payment_reference: posting.payment_reference,
          amount_minor: posting.amount_minor,
          currency: posting.currency_code,
        })) as T[]
    }

    return []
  }

  async execute(sql: string, values: unknown[] = []): Promise<void> {
    if (sql.includes('INSERT INTO audit_logs')) {
      return
    }

    if (sql.includes('INSERT INTO payment_postings')) {
      this.paymentPostings.push({
        id: values[0],
        customer_id: values[1],
        payment_method: values[2],
        source: values[3],
        payment_reference: values[4],
        transaction_id: values[5],
        amount_minor: values[6],
        currency_code: values[7],
        status: values[8],
        posted_at: values[9],
        notes: values[10],
        created_at: '2026-04-01 09:00:00',
      })
      return
    }

    if (sql.includes('INSERT INTO payment_references')) {
      this.paymentReferences.push({ payment_reference: values[0], payment_posting_id: values[1], source: values[2] })
      return
    }

    if (sql.includes('INSERT INTO payment_allocations')) {
      this.paymentAllocations.push({ id: this.allocationId++, payment_posting_id: values[0], bill_id: values[1], allocated_minor: values[2] })
      return
    }

    if (sql.includes('INSERT INTO fund_ledger_entries')) {
      this.fundLedger.push({
        id: values[0],
        entry_type: values[1],
        direction: values[2],
        customer_id: values[3],
        bill_id: values[4],
        payment_posting_id: values[5],
        amount_minor: values[6],
        currency: values[7],
        created_at: '2026-04-01 09:00:00',
      })
      return
    }

    if (sql.includes('INSERT INTO receipts')) {
      this.receipts.push({
        id: values[0],
        bill_id: values[1],
        payment_posting_id: values[2],
        receipt_number: values[3],
        receipt_type: values[4],
        issued_at: values[5],
        amount_minor: values[6],
        currency: values[7],
      })
      return
    }

    if (sql.includes('UPDATE bills') && sql.includes('amount_paid_minor')) {
      const bill = this.bills.find((entry) => entry.id === values[4])
      if (bill) {
        bill.amount_paid_minor = values[0]
        bill.balance_minor = values[1]
        bill.status = values[2]
        bill.closed_at = values[3] ?? bill.closed_at
      }
      return
    }

    if (sql.includes('INSERT INTO wechat_statement_imports')) {
      this.statementImports.push({
        id: values[0],
        statement_label: values[1],
        parser_profile: values[2],
        row_count: values[3],
        valid_row_count: values[4],
        invalid_row_count: values[5],
        created_at: '2026-04-01 10:00:00',
      })
      return
    }

    if (sql.includes('INSERT INTO wechat_statement_rows')) {
      this.statementRows.push({
        id: this.itemId++,
        statement_import_id: values[0],
        payment_reference: values[1],
        amount_minor: values[2],
        currency_code: values[3],
        posted_at: values[4],
        raw_description: values[5],
        row_status: values[6],
        invalid_reason: values[7],
      })
      return
    }

    if (sql.includes('INSERT INTO reconciliation_runs')) {
      this.reconciliationRuns.push({
        id: values[0],
        status: values[1],
        statement_import_id: values[2],
        statement_label: this.statementImports.find((entry) => entry.id === values[2])?.statement_label ?? null,
        matched_count: values[5],
        duplicate_count: values[6],
        unmatched_internal_count: values[7],
        unmatched_external_count: values[8],
        invalid_record_count: values[9],
        created_at: '2026-04-01 10:05:00',
      })
      return
    }

    if (sql.includes('INSERT INTO reconciliation_run_items')) {
      this.reconciliationItems.push({
        id: this.itemId++,
        reconciliation_run_id: values[0],
        outcome: values[1],
        payment_reference: values[2],
        amount_minor: values[3],
        currency: values[4],
        detail: values[5],
      })
      return
    }
  }

  async transaction<T>(handler: (executor: FakePaymentsDatabase) => Promise<T>): Promise<T> {
    return handler(this)
  }

  private toBillRow(bill: Record<string, unknown>) {
    return {
      ...bill,
      customer_name: this.customers.get(bill.customer_id as string)?.display_name,
      order_number: 'ORD-SEED-1',
    }
  }
}

describe('payments service', () => {
  it('posts an offline payment, allocates to the bill, and records fund ledger entries', async () => {
    const database = new FakePaymentsDatabase()

    const result = await postOfflinePayment(
      { database: database as never },
      'user_bootstrap_admin',
      'req_pay_1',
      {
        customer_id: 'customer_seed_1',
        bill_ids: ['bill_seed_1'],
        payment_method: 'cash',
        amount: { amount_minor: 19440, currency: 'USD' },
        payment_reference: 'CASH-20260401-001',
        posted_at: '2026-04-01T10:00:00.000Z',
      },
    )

    expect('result' in result).toBe(false)
    expect(database.bills[0]?.status).toBe('paid')
    expect(database.fundLedger).toHaveLength(2)

    const postings = await listPayments({ database: database as never })
    expect(postings[0]?.receipt_number).toContain('RCP-')
  })

  it('returns duplicate_reference for repeated payment references', async () => {
    const database = new FakePaymentsDatabase()

    await postOfflinePayment(
      { database: database as never },
      'user_bootstrap_admin',
      'req_pay_2',
      {
        customer_id: 'customer_seed_1',
        bill_ids: ['bill_seed_1'],
        payment_method: 'check',
        amount: { amount_minor: 5000, currency: 'USD' },
        payment_reference: 'CHK-20260401-001',
        posted_at: '2026-04-01T10:00:00.000Z',
      },
    )

    const duplicate = await postOfflinePayment(
      { database: database as never },
      'user_bootstrap_admin',
      'req_pay_3',
      {
        customer_id: 'customer_seed_1',
        bill_ids: ['bill_seed_1'],
        payment_method: 'check',
        amount: { amount_minor: 5000, currency: 'USD' },
        payment_reference: 'CHK-20260401-001',
        posted_at: '2026-04-01T10:00:00.000Z',
      },
    )

    expect(duplicate).toMatchObject({ result: 'duplicate_reference', payment_reference: 'CHK-20260401-001' })
  })

  it('allocates a single payment across multiple bills in order', async () => {
    const database = new FakePaymentsDatabase()

    const result = await postOfflinePayment(
      { database: database as never },
      'user_bootstrap_admin',
      'req_pay_split',
      {
        customer_id: 'customer_seed_1',
        bill_ids: ['bill_seed_1', 'bill_seed_2'],
        payment_method: 'card',
        amount: { amount_minor: 19940, currency: 'USD' },
        payment_reference: 'CARD-20260401-SPLIT',
        posted_at: '2026-04-01T10:00:00.000Z',
      },
    )

    expect('result' in result).toBe(false)
    expect(database.paymentAllocations).toEqual([
      expect.objectContaining({ bill_id: 'bill_seed_1', allocated_minor: 19440 }),
      expect.objectContaining({ bill_id: 'bill_seed_2', allocated_minor: 500 }),
    ])
    expect(database.bills.find((bill) => bill.id === 'bill_seed_1')?.status).toBe('paid')
    expect(database.bills.find((bill) => bill.id === 'bill_seed_2')?.balance_minor).toBe(500)
  })

  it('rejects malformed WeChat notifications before posting', async () => {
    const database = new FakePaymentsDatabase()

    await expect(ingestWeChatNotification(
      { database: database as never },
      'user_bootstrap_admin',
      'req_pay_bad_wechat',
      {
        customer_id: 'customer_seed_1',
        bill_ids: ['bill_seed_1'],
        amount: { amount_minor: 19440, currency: 'USD' },
        payment_reference: 'WX-BAD-001',
        posted_at: '2026-04-01T10:00:00.000Z',
        transaction_id: '   ',
      },
    )).rejects.toMatchObject({ status: 422, code: 'VALIDATION_ERROR' })
  })

  it('imports statement rows and reports reconciliation exceptions', async () => {
    const database = new FakePaymentsDatabase()

    await ingestWeChatNotification(
      { database: database as never },
      'user_bootstrap_admin',
      'req_pay_4',
      {
        customer_id: 'customer_seed_1',
        bill_ids: ['bill_seed_1'],
        amount: { amount_minor: 19440, currency: 'USD' },
        payment_reference: 'WX-20260401-MATCH',
        posted_at: '2026-04-01T10:00:00.000Z',
        transaction_id: 'wx-match-1',
      },
    )

    await ingestWeChatNotification(
      { database: database as never },
      'user_bootstrap_admin',
      'req_pay_5',
      {
        customer_id: 'customer_seed_1',
        bill_ids: ['bill_seed_2'],
        amount: { amount_minor: 1000, currency: 'USD' },
        payment_reference: 'WX-20260401-INTERNAL-ONLY',
        posted_at: '2026-04-01T11:00:00.000Z',
        transaction_id: 'wx-internal-1',
      },
    )

    const imports = await importWeChatStatement(
      { database: database as never },
      'user_bootstrap_admin',
      'req_pay_6',
      {
        statement_label: 'WeChat April batch',
        parser_profile: 'wechat-standard',
        rows: [
          { payment_reference: 'WX-20260401-MATCH', amount_minor: 19440, currency: 'USD', posted_at: '2026-04-01T10:00:00.000Z' },
          { payment_reference: 'WX-20260401-MATCH', amount_minor: 19440, currency: 'USD', posted_at: '2026-04-01T10:00:00.000Z' },
          { payment_reference: 'WX-20260401-UNMATCHED', amount_minor: 5000, currency: 'USD', posted_at: '2026-04-01T10:10:00.000Z' },
          { payment_reference: '', amount_minor: 0, currency: 'USD', posted_at: '2026-04-01T10:15:00.000Z' },
        ],
      },
    )

    const runs = await runReconciliation(
      { database: database as never },
      'user_bootstrap_admin',
      'req_pay_7',
      { statement_import_id: imports[0]!.id },
    )

    expect(runs[0]?.status).toBe('completed_with_exceptions')
    expect(runs[0]?.matched_count).toBe(1)
    expect(runs[0]?.duplicate_count).toBe(1)
    expect(runs[0]?.unmatched_external_count).toBe(1)
    expect(runs[0]?.invalid_record_count).toBe(1)
    expect(runs[0]?.unmatched_internal_count).toBe(1)
  })
})

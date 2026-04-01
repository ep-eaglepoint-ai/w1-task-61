import { describe, expect, it } from 'vitest'

import {
  createDirectBill,
  createBillingSchedule,
  getBillDetail,
  getBills,
  getBillingSchedules,
  getInvoice,
  getReceipt,
  issueBill,
  triggerBillingRun,
  waiveBill,
} from '../src/modules/billing/service.js'

class FakeBillingDatabase {
  customers = new Map<string, Record<string, unknown>>([
    [
      'customer_seed_1',
      {
        id: 'customer_seed_1',
        display_name: 'Alex Morgan',
        created_by: 'user_customer_service_1',
      },
    ],
  ])

  orders = new Map<string, Record<string, unknown>>([
    [
      'order_seed_1',
      {
        id: 'order_seed_1',
        order_number: 'ORD-SEED-1',
        customer_id: 'customer_seed_1',
        status: 'fulfilled',
        currency_code: 'USD',
        pricing_total_minor: 19440,
        created_by: 'user_customer_service_1',
      },
    ],
  ])

  private schedules: Array<Record<string, unknown>> = []
  private runs: Array<Record<string, unknown>> = []
  bills: Array<Record<string, unknown>> = []
  private billLines: Array<Record<string, unknown>> = []
  private invoices: Array<Record<string, unknown>> = []
  private receipts: Array<Record<string, unknown>> = []
  private billLineId = 1

  async query<T>(sql: string, values: unknown[] = []): Promise<T[]> {
    if (sql.includes('FROM customers') && sql.includes('email_encrypted')) {
      const customer = this.customers.get(values[0] as string)
      return customer
        ? ([{
            id: customer.id,
            customer_number: 'CUS-SEED-DEFAULT',
            display_name: customer.display_name,
            company_name: null,
            email_encrypted: null,
            email_masked: null,
            phone_encrypted: null,
            phone_masked: null,
            notes: null,
            created_at: '2026-04-01 00:00:00',
          }] as T[])
        : []
    }

    if (sql.includes('FROM orders') && sql.includes('pricing_total_minor')) {
      const order = this.orders.get(values[0] as string)
      if (!order) {
        return []
      }

      return [
        {
          ...order,
          customer_name: this.customers.get(order.customer_id as string)?.display_name,
          customer_created_by: this.customers.get(order.customer_id as string)?.created_by,
          order_created_by: order.created_by,
          order_status: order.status,
        },
      ] as T[]
    }

    if (sql.includes('FROM billing_schedules') && sql.includes('WHERE billing_schedules.order_id = ?')) {
      const schedule = this.schedules.find((entry) => entry.order_id === values[0] && entry.status === 'active')
      return schedule ? ([this.toScheduleRow(schedule)] as T[]) : []
    }

    if (sql.includes('FROM billing_schedules') && sql.includes('WHERE billing_schedules.status =')) {
      const asOf = new Date(values[0] as string).getTime()
      return this.schedules
        .filter((entry) => entry.status === 'active' && new Date(entry.next_generation_at as string).getTime() <= asOf)
        .map((entry) => this.toScheduleRow(entry)) as T[]
    }

    if (sql.includes('FROM billing_schedules') && sql.includes('ORDER BY billing_schedules.created_at DESC')) {
      return this.schedules.map((entry) => this.toScheduleRow(entry)) as T[]
    }

    if (sql.includes('FROM bill_generation_runs')) {
      return [...this.runs].reverse() as T[]
    }

    if (sql.includes('FROM bills') && sql.includes('LEFT JOIN invoices ON invoices.bill_id = bills.id') && sql.includes('ORDER BY bills.created_at DESC')) {
      return [...this.bills]
        .reverse()
        .map((bill) => ({
          id: bill.id,
          bill_number: bill.bill_number,
          customer_id: bill.customer_id,
          customer_name: this.customers.get(bill.customer_id as string)?.display_name,
          customer_created_by: this.customers.get(bill.customer_id as string)?.created_by,
          order_id: bill.order_id,
          order_number: bill.order_id ? this.orders.get(bill.order_id as string)?.order_number : null,
          order_status: bill.order_id ? this.orders.get(bill.order_id as string)?.status : null,
          order_created_by: bill.order_id ? this.orders.get(bill.order_id as string)?.created_by : null,
          bill_type: bill.bill_type,
          status: bill.status,
          due_at: bill.due_at,
          total_minor: bill.total_minor,
          balance_minor: bill.balance_minor,
          currency: bill.currency_code,
          invoice_number: this.invoices.find((entry) => entry.bill_id === bill.id)?.invoice_number ?? null,
          receipt_number: this.receipts.find((entry) => entry.bill_id === bill.id)?.receipt_number ?? null,
          created_at: bill.created_at,
        })) as T[]
    }

    if (sql.includes('FROM bills') && sql.includes('WHERE bills.id = ?')) {
      const bill = this.bills.find((entry) => entry.id === values[0])
      if (!bill) {
        return []
      }

      return [this.toBillRow(bill)] as T[]
    }

    if (sql.includes('FROM bills') && sql.includes("bills.source_bill_id = ?")) {
      const bill = this.bills.find((entry) => entry.source_bill_id === values[0] && entry.bill_type === 'penalty' && entry.status !== 'waived')
      return bill ? ([this.toBillRow(bill)] as T[]) : []
    }

    if (sql.includes('FROM bills') && sql.includes("bills.bill_type IN ('recurring', 'supplemental')")) {
      const asOf = new Date(values[0] as string).getTime()
      return this.bills
        .filter((bill) => ['issued', 'partially_paid', 'overdue', 'penalized'].includes(bill.status as string))
        .filter((bill) => Number(bill.balance_minor) > 0)
        .filter((bill) => new Date(bill.due_at as string).getTime() + Number(bill.grace_period_days) * 86_400_000 < asOf)
        .map((bill) => this.toBillRow(bill)) as T[]
    }

    if (sql.includes('FROM bill_lines')) {
      return this.billLines.filter((entry) => entry.bill_id === values[0]).map((entry) => ({
        id: entry.id,
        line_type: entry.line_type,
        description: entry.description,
        quantity: entry.quantity,
        unit_amount_minor: entry.unit_amount_minor,
        line_total_minor: entry.line_total_minor,
      })) as T[]
    }

    if (sql.includes('FROM invoices') && sql.includes('WHERE bill_id = ?')) {
      const invoice = this.invoices.find((entry) => entry.bill_id === values[0])
      return invoice ? ([this.toInvoiceRow(invoice)] as T[]) : []
    }

    if (sql.includes('FROM invoices') && sql.includes('WHERE id = ?')) {
      const invoice = this.invoices.find((entry) => entry.id === values[0])
      return invoice ? ([this.toInvoiceRow(invoice)] as T[]) : []
    }

    if (sql.includes('FROM receipts') && sql.includes('WHERE bill_id = ?')) {
      const receipt = this.receipts.find((entry) => entry.bill_id === values[0])
      return receipt ? ([this.toReceiptRow(receipt)] as T[]) : []
    }

    if (sql.includes('FROM receipts') && sql.includes('WHERE id = ?')) {
      const receipt = this.receipts.find((entry) => entry.id === values[0])
      return receipt ? ([this.toReceiptRow(receipt)] as T[]) : []
    }

    return []
  }

  async execute(sql: string, values: unknown[] = []): Promise<void> {
    if (sql.includes('INSERT INTO audit_logs')) {
      return
    }

    if (sql.includes('INSERT INTO billing_schedules')) {
      this.schedules.push({
        id: values[0],
        customer_id: values[1],
        order_id: values[2],
        schedule_type: values[3],
        status: 'active',
        amount_minor: values[4],
        currency_code: values[5],
        next_generation_at: values[6],
        due_in_days: values[7],
        grace_period_days: values[8],
        late_fee_rate_bps: values[9],
        late_fee_minimum_minor: values[10],
        notes: values[11],
        created_at: '2026-04-01 00:05:00',
      })
      return
    }

    if (sql.includes('UPDATE billing_schedules SET next_generation_at = ?')) {
      const schedule = this.schedules.find((entry) => entry.id === values[1])
      if (schedule) {
        schedule.next_generation_at = values[0]
      }
      return
    }

    if (sql.includes("UPDATE billing_schedules SET status = 'completed'")) {
      const schedule = this.schedules.find((entry) => entry.id === values[0])
      if (schedule) {
        schedule.status = 'completed'
      }
      return
    }

    if (sql.includes('INSERT INTO bill_generation_runs')) {
      this.runs.push({
        id: values[0],
        run_type: values[1],
        status: values[2],
        as_of: values[3],
        generated_bill_count: values[4],
        affected_schedule_count: values[5],
        note: values[6],
        created_at: '2026-04-01 00:05:00',
      })
      return
    }

    if (sql.includes('UPDATE bill_generation_runs')) {
      const run = this.runs.find((entry) => entry.id === values[4])
      if (run) {
        run.status = values[0]
        run.generated_bill_count = values[1]
        run.affected_schedule_count = values[2]
        run.note = values[3]
      }
      return
    }

    if (sql.includes('INSERT INTO bills')) {
      this.bills.push({
        id: values[0],
        bill_number: values[1],
        schedule_id: values[2],
        customer_id: values[3],
        order_id: values[4],
        bill_type: values[5],
        status: values[6],
        currency_code: values[7],
        due_at: values[8],
        generated_at: values[9],
        subtotal_minor: values[10],
        tax_minor: values[11],
        penalty_minor: values[12],
        total_minor: values[13],
        balance_minor: values[14],
        grace_period_days: values[15],
        late_fee_rate_bps: values[16],
        late_fee_minimum_minor: values[17],
        source_bill_id: values[18],
        generation_run_id: values[19],
        created_at: '2026-04-01 00:05:00',
        issued_at: null,
        closed_at: null,
        waived_at: null,
        amount_paid_minor: 0,
        amount_waived_minor: 0,
      })
      return
    }

    if (sql.includes('INSERT INTO bill_lines')) {
      this.billLines.push({
        id: this.billLineId++,
        bill_id: values[0],
        line_type: values[1],
        description: values[2],
        quantity: values[3],
        unit_amount_minor: values[4],
        line_total_minor: values[5],
      })
      return
    }

    if (sql.includes("UPDATE bills SET status = 'overdue'")) {
      const asOf = new Date(values[0] as string).getTime()
      for (const bill of this.bills) {
        if (!['issued', 'partially_paid'].includes(bill.status as string)) {
          continue
        }
        if (Number(bill.balance_minor) <= 0) {
          continue
        }
        const cutoff = new Date(bill.due_at as string).getTime() + Number(bill.grace_period_days) * 86_400_000
        if (cutoff < asOf) {
          bill.status = 'overdue'
        }
      }
      return
    }

    if (sql.includes("UPDATE bills SET status = 'issued'")) {
      const bill = this.bills.find((entry) => entry.id === values[1])
      if (bill) {
        bill.status = 'issued'
        bill.issued_at = values[0]
      }
      return
    }

    if (sql.includes("UPDATE bills SET status = 'penalized'")) {
      const bill = this.bills.find((entry) => entry.id === values[0])
      if (bill) {
        bill.status = 'penalized'
      }
      return
    }

    if (sql.includes("UPDATE bills") && sql.includes("status = 'waived'")) {
      const bill = this.bills.find((entry) => entry.id === values[3])
      if (bill) {
        bill.status = 'waived'
        bill.waived_at = values[0]
        bill.closed_at = values[1]
        bill.amount_waived_minor = values[2]
        bill.balance_minor = 0
      }
      return
    }

    if (sql.includes('INSERT INTO invoices')) {
      this.invoices.push({
        id: values[0],
        bill_id: values[1],
        invoice_number: values[2],
        status: 'issued',
        issued_at: values[3],
        total_minor: values[4],
        currency_code: values[5],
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
        currency_code: values[7],
      })
      return
    }
  }

  async transaction<T>(handler: (executor: FakeBillingDatabase) => Promise<T>): Promise<T> {
    return handler(this)
  }

  seedOverdueBill() {
    this.bills.push({
      id: 'bill_overdue_1',
      bill_number: 'BIL-OVERDUE-1',
      schedule_id: 'schedule_overdue_1',
      customer_id: 'customer_seed_1',
      order_id: 'order_seed_1',
      bill_type: 'recurring',
      status: 'issued',
      currency_code: 'USD',
      due_at: '2026-03-10 00:00:00',
      generated_at: '2026-03-01 00:05:00',
      subtotal_minor: 19440,
      tax_minor: 0,
      penalty_minor: 0,
      total_minor: 19440,
      balance_minor: 19440,
      grace_period_days: 5,
      late_fee_rate_bps: 150,
      late_fee_minimum_minor: 500,
      source_bill_id: null,
      generation_run_id: 'run_seed_1',
      created_at: '2026-03-01 00:05:00',
      issued_at: '2026-03-01 08:00:00',
      closed_at: null,
      waived_at: null,
      amount_paid_minor: 0,
      amount_waived_minor: 0,
    })
  }

  getFirstBillId(): string {
    return String(this.bills[0]?.id)
  }

  getPenaltyBillId(): string {
    return String(this.bills.find((entry) => entry.bill_type === 'penalty')?.id)
  }

  private toScheduleRow(entry: Record<string, unknown>) {
    return {
      id: entry.id,
      customer_id: entry.customer_id,
      customer_name: this.customers.get(entry.customer_id as string)?.display_name,
      customer_created_by: this.customers.get(entry.customer_id as string)?.created_by,
      order_id: entry.order_id,
      order_number: this.orders.get(entry.order_id as string)?.order_number,
      order_status: this.orders.get(entry.order_id as string)?.status,
      order_created_by: this.orders.get(entry.order_id as string)?.created_by,
      schedule_type: entry.schedule_type,
      status: entry.status,
      amount_minor: entry.amount_minor,
      currency: entry.currency_code,
      next_generation_at: entry.next_generation_at,
      due_in_days: entry.due_in_days,
      grace_period_days: entry.grace_period_days,
      late_fee_rate_bps: entry.late_fee_rate_bps,
      late_fee_minimum_minor: entry.late_fee_minimum_minor,
      notes: entry.notes,
      created_at: entry.created_at,
    }
  }

  private toBillRow(entry: Record<string, unknown>) {
    return {
      id: entry.id,
      bill_number: entry.bill_number,
      schedule_id: entry.schedule_id,
      customer_id: entry.customer_id,
      customer_name: this.customers.get(entry.customer_id as string)?.display_name,
      customer_created_by: this.customers.get(entry.customer_id as string)?.created_by,
      order_id: entry.order_id,
      order_number: entry.order_id ? this.orders.get(entry.order_id as string)?.order_number : null,
      order_status: entry.order_id ? this.orders.get(entry.order_id as string)?.status : null,
      order_created_by: entry.order_id ? this.orders.get(entry.order_id as string)?.created_by : null,
      bill_type: entry.bill_type,
      status: entry.status,
      currency_code: entry.currency_code,
      due_at: entry.due_at,
      generated_at: entry.generated_at,
      issued_at: entry.issued_at,
      closed_at: entry.closed_at,
      waived_at: entry.waived_at,
      subtotal_minor: entry.subtotal_minor,
      tax_minor: entry.tax_minor,
      penalty_minor: entry.penalty_minor,
      total_minor: entry.total_minor,
      amount_paid_minor: entry.amount_paid_minor,
      amount_waived_minor: entry.amount_waived_minor,
      balance_minor: entry.balance_minor,
      grace_period_days: entry.grace_period_days,
      late_fee_rate_bps: entry.late_fee_rate_bps,
      late_fee_minimum_minor: entry.late_fee_minimum_minor,
      source_bill_id: entry.source_bill_id,
      generation_run_id: entry.generation_run_id,
      created_at: entry.created_at,
    }
  }

  private toInvoiceRow(entry: Record<string, unknown>) {
    return {
      id: entry.id,
      bill_id: entry.bill_id,
      invoice_number: entry.invoice_number,
      status: entry.status,
      issued_at: entry.issued_at,
      total_minor: entry.total_minor,
      currency: entry.currency_code,
    }
  }

  private toReceiptRow(entry: Record<string, unknown>) {
    return {
      id: entry.id,
      bill_id: entry.bill_id,
      payment_posting_id: entry.payment_posting_id,
      receipt_number: entry.receipt_number,
      receipt_type: entry.receipt_type,
      issued_at: entry.issued_at,
      amount_minor: entry.amount_minor,
      currency: entry.currency_code,
    }
  }
}

describe('billing service', () => {
  it('creates initial and supplemental direct bills', async () => {
    const database = new FakeBillingDatabase()

    const initialBills = await createDirectBill(
      { database: database as never, now: () => new Date('2026-04-01T00:05:00.000Z') },
      'user_bootstrap_admin',
      'req_billing_direct_1',
      {
        customer_id: 'customer_seed_1',
        order_id: 'order_seed_1',
        bill_type: 'initial',
        amount_minor: 19440,
        due_at: '2026-04-08T00:05:00.000Z',
        description: 'Initial rental charge',
      },
    )

    expect(initialBills[0]?.bill_type).toBe('initial')

    const supplementalBills = await createDirectBill(
      { database: database as never, now: () => new Date('2026-04-02T00:05:00.000Z') },
      'user_bootstrap_admin',
      'req_billing_direct_2',
      {
        customer_id: 'customer_seed_1',
        order_id: 'order_seed_1',
        bill_type: 'supplemental',
        amount_minor: 2500,
        due_at: '2026-04-09T00:05:00.000Z',
        description: 'Supplemental onsite setup fee',
      },
    )

    expect(supplementalBills[0]?.bill_type).toBe('supplemental')
    expect(supplementalBills).toHaveLength(2)
  })

  it('creates a billing schedule from a fulfilled order total', async () => {
    const database = new FakeBillingDatabase()

    const schedules = await createBillingSchedule(
      { database: database as never, now: () => new Date('2026-04-01T00:05:00.000Z') },
      'user_bootstrap_admin',
      'req_billing_1',
      {
        customer_id: 'customer_seed_1',
        order_id: 'order_seed_1',
        schedule_type: 'monthly',
        next_generation_at: '2026-04-01T00:05:00.000Z',
        billing_terms: {
          due_in_days: 7,
          grace_period_days: 5,
          late_fee_rate_bps: 150,
          late_fee_minimum_minor: 500,
        },
      },
    )

    expect(schedules).toHaveLength(1)
    expect(schedules[0]?.amount_minor).toBe(19440)
  })

  it('scopes billing schedule reads for limited roles', async () => {
    const database = new FakeBillingDatabase()
    database.customers.set('customer_seed_2', {
      id: 'customer_seed_2',
      display_name: 'Jamie Patel',
      created_by: 'user_customer_service_2',
    })
    database.orders.set('order_seed_2', {
      id: 'order_seed_2',
      order_number: 'ORD-SEED-2',
      customer_id: 'customer_seed_2',
      status: 'fulfilled',
      currency_code: 'USD',
      pricing_total_minor: 12000,
      created_by: 'user_customer_service_2',
    })

    await createBillingSchedule(
      { database: database as never, now: () => new Date('2026-04-01T00:05:00.000Z') },
      'user_bootstrap_admin',
      'req_billing_schedule_scope_1',
      {
        customer_id: 'customer_seed_1',
        order_id: 'order_seed_1',
        schedule_type: 'monthly',
        next_generation_at: '2026-04-01T00:05:00.000Z',
        billing_terms: {
          due_in_days: 7,
          grace_period_days: 5,
          late_fee_rate_bps: 150,
          late_fee_minimum_minor: 500,
        },
      },
    )

    await createBillingSchedule(
      { database: database as never, now: () => new Date('2026-04-01T00:06:00.000Z') },
      'user_bootstrap_admin',
      'req_billing_schedule_scope_2',
      {
        customer_id: 'customer_seed_2',
        order_id: 'order_seed_2',
        schedule_type: 'monthly',
        next_generation_at: '2026-04-01T00:06:00.000Z',
        billing_terms: {
          due_in_days: 7,
          grace_period_days: 5,
          late_fee_rate_bps: 150,
          late_fee_minimum_minor: 500,
        },
      },
    )

    const agentOneSchedules = await getBillingSchedules(
      { database: database as never },
      { id: 'user_customer_service_1', roles: ['customer_service_agent'] },
    )
    const agentTwoSchedules = await getBillingSchedules(
      { database: database as never },
      { id: 'user_customer_service_2', roles: ['customer_service_agent'] },
    )
    const opsManagerSchedules = await getBillingSchedules(
      { database: database as never },
      { id: 'user_operations_manager_1', roles: ['operations_manager'] },
    )

    expect(agentOneSchedules.map((schedule) => schedule.customer_id)).toEqual(['customer_seed_1'])
    expect(agentTwoSchedules.map((schedule) => schedule.customer_id)).toEqual(['customer_seed_2'])
    expect(opsManagerSchedules.map((schedule) => schedule.customer_id).sort()).toEqual(['customer_seed_1', 'customer_seed_2'])
  })

  it('rejects invalid billing terms before creating a schedule', async () => {
    const database = new FakeBillingDatabase()

    await expect(createBillingSchedule(
      { database: database as never, now: () => new Date('2026-04-01T00:05:00.000Z') },
      'user_bootstrap_admin',
      'req_billing_invalid_terms',
      {
        customer_id: 'customer_seed_1',
        order_id: 'order_seed_1',
        schedule_type: 'monthly',
        next_generation_at: '2026-04-01T00:05:00.000Z',
        billing_terms: {
          due_in_days: 0,
          grace_period_days: 5,
          late_fee_rate_bps: 150,
          late_fee_minimum_minor: 500,
        },
      },
    )).rejects.toMatchObject({ status: 422, code: 'VALIDATION_ERROR' })
  })

  it('runs monthly generation and creates a generated bill', async () => {
    const database = new FakeBillingDatabase()
    await createBillingSchedule(
      { database: database as never, now: () => new Date('2026-04-01T00:05:00.000Z') },
      'user_bootstrap_admin',
      'req_billing_2',
      {
        customer_id: 'customer_seed_1',
        order_id: 'order_seed_1',
        schedule_type: 'monthly',
        next_generation_at: '2026-04-01T00:05:00.000Z',
        billing_terms: {
          due_in_days: 7,
          grace_period_days: 5,
          late_fee_rate_bps: 150,
          late_fee_minimum_minor: 500,
        },
      },
    )

    const runs = await triggerBillingRun(
      { database: database as never, now: () => new Date('2026-04-01T00:05:00.000Z') },
      'user_bootstrap_admin',
      'req_billing_3',
      { run_type: 'monthly' },
    )

    expect(runs[0]?.generated_bill_count).toBe(1)

    const detail = await getBillDetail({ database: database as never }, { id: 'user_bootstrap_admin', roles: ['administrator'] }, database.getFirstBillId())
    expect(detail.status).toBe('generated')
    expect(detail.lines[0]?.line_type).toBe('base')
  })

  it('issues a generated bill and creates an invoice record', async () => {
    const database = new FakeBillingDatabase()
    await createBillingSchedule(
      { database: database as never, now: () => new Date('2026-04-01T00:05:00.000Z') },
      'user_bootstrap_admin',
      'req_billing_4',
      {
        customer_id: 'customer_seed_1',
        order_id: 'order_seed_1',
        schedule_type: 'monthly',
        next_generation_at: '2026-04-01T00:05:00.000Z',
        billing_terms: {
          due_in_days: 7,
          grace_period_days: 5,
          late_fee_rate_bps: 150,
          late_fee_minimum_minor: 500,
        },
      },
    )
    await triggerBillingRun(
      { database: database as never, now: () => new Date('2026-04-01T00:05:00.000Z') },
      'user_bootstrap_admin',
      'req_billing_5',
      { run_type: 'monthly' },
    )

    const billId = database.getFirstBillId()
    const result = await issueBill(
      { database: database as never, now: () => new Date('2026-04-01T08:00:00.000Z') },
      'user_bootstrap_admin',
      'req_billing_6',
      billId,
    )

    expect(result.status).toBe('issued')
    const detail = await getBillDetail({ database: database as never }, { id: 'user_bootstrap_admin', roles: ['administrator'] }, billId)
    expect(detail.invoice?.invoice_number).toContain('INV-')

    await expect(issueBill(
      { database: database as never, now: () => new Date('2026-04-01T09:00:00.000Z') },
      'user_bootstrap_admin',
      'req_billing_6b',
      billId,
    )).rejects.toMatchObject({ status: 409, code: 'STATE_TRANSITION_BLOCKED' })
  })

  it('creates a penalty bill for overdue balances and supports waivers', async () => {
    const database = new FakeBillingDatabase()
    database.seedOverdueBill()

    const runs = await triggerBillingRun(
      { database: database as never, now: () => new Date('2026-04-01T00:05:00.000Z') },
      'user_bootstrap_admin',
      'req_billing_7',
      { run_type: 'penalty' },
    )

    expect(runs[0]?.generated_bill_count).toBe(1)
    const penaltyBillId = database.getPenaltyBillId()

    const waived = await waiveBill(
      { database: database as never, now: () => new Date('2026-04-01T09:00:00.000Z') },
      'user_bootstrap_admin',
      'req_billing_8',
      penaltyBillId,
      { reason: 'Manager approved write-off' },
    )

    expect(waived.status).toBe('waived')
    const detail = await getBillDetail({ database: database as never }, { id: 'user_bootstrap_admin', roles: ['administrator'] }, penaltyBillId)
    expect(detail.receipt?.receipt_number).toContain('RCP-')
    expect(detail.balance_minor).toBe(0)
  })

  it('applies penalty generation only after the exact grace boundary passes', async () => {
    const database = new FakeBillingDatabase()
    database.seedOverdueBill()

    const beforeBoundaryRuns = await triggerBillingRun(
      { database: database as never, now: () => new Date('2026-03-15T00:00:00.000Z') },
      'user_bootstrap_admin',
      'req_billing_grace_before',
      { run_type: 'penalty', as_of: '2026-03-15T00:00:00.000Z' },
    )

    expect(beforeBoundaryRuns[0]?.generated_bill_count ?? 0).toBe(0)

    const afterBoundaryRuns = await triggerBillingRun(
      { database: database as never, now: () => new Date('2026-03-15T00:00:01.000Z') },
      'user_bootstrap_admin',
      'req_billing_grace_after',
      { run_type: 'penalty', as_of: '2026-03-15T00:00:01.000Z' },
    )

    expect(afterBoundaryRuns[0]?.generated_bill_count).toBe(1)
  })

  it('scopes bill, invoice, and receipt reads for limited roles', async () => {
    const database = new FakeBillingDatabase()
    database.customers.set('customer_seed_2', {
      id: 'customer_seed_2',
      display_name: 'Jamie Patel',
      created_by: 'user_customer_service_2',
    })
    database.orders.set('order_seed_2', {
      id: 'order_seed_2',
      order_number: 'ORD-SEED-2',
      customer_id: 'customer_seed_2',
      status: 'fulfilled',
      currency_code: 'USD',
      pricing_total_minor: 12000,
      created_by: 'user_customer_service_2',
    })

    await createDirectBill(
      { database: database as never, now: () => new Date('2026-04-03T00:05:00.000Z') },
      'user_bootstrap_admin',
      'req_billing_scope_1',
      {
        customer_id: 'customer_seed_2',
        order_id: 'order_seed_2',
        bill_type: 'initial',
        amount_minor: 12000,
        due_at: '2026-04-10T00:05:00.000Z',
        description: 'Scoped initial rental charge',
      },
    )

    const billsForAgentOne = await getBills(
      { database: database as never },
      { id: 'user_customer_service_1', roles: ['customer_service_agent'] },
    )

    expect(billsForAgentOne).toHaveLength(0)

    const billsForOpsManager = await getBills(
      { database: database as never },
      { id: 'user_operations_manager_1', roles: ['operations_manager'] },
    )

    expect(billsForOpsManager.map((bill) => bill.customer_id)).toContain('customer_seed_2')

    await createBillingSchedule(
      { database: database as never, now: () => new Date('2026-04-01T00:05:00.000Z') },
      'user_bootstrap_admin',
      'req_billing_scope_2',
      {
        customer_id: 'customer_seed_1',
        order_id: 'order_seed_1',
        schedule_type: 'monthly',
        next_generation_at: '2026-04-01T00:05:00.000Z',
        billing_terms: {
          due_in_days: 7,
          grace_period_days: 5,
          late_fee_rate_bps: 150,
          late_fee_minimum_minor: 500,
        },
      },
    )
    await triggerBillingRun(
      { database: database as never, now: () => new Date('2026-04-01T00:05:00.000Z') },
      'user_bootstrap_admin',
      'req_billing_scope_3',
      { run_type: 'monthly' },
    )
    const refreshedOpsBills = await getBills(
      { database: database as never },
      { id: 'user_operations_manager_1', roles: ['operations_manager'] },
    )
    expect(refreshedOpsBills.map((bill) => bill.customer_id)).toContain('customer_seed_1')
    const scopedBillId = String(database.bills.find((bill) => bill.customer_id === 'customer_seed_1')?.id)
    await issueBill(
      { database: database as never, now: () => new Date('2026-04-01T08:00:00.000Z') },
      'user_bootstrap_admin',
      'req_billing_scope_4',
      scopedBillId,
    )
    const detail = await getBillDetail(
      { database: database as never },
      { id: 'user_customer_service_1', roles: ['customer_service_agent'] },
      scopedBillId,
    )

    expect(detail.customer_id).toBe('customer_seed_1')
    expect(detail.invoice?.invoice_number).toContain('INV-')

    const invoice = await getInvoice(
      { database: database as never },
      { id: 'user_customer_service_1', roles: ['customer_service_agent'] },
      detail.invoice!.id,
    )
    await waiveBill(
      { database: database as never, now: () => new Date('2026-04-02T09:00:00.000Z') },
      'user_bootstrap_admin',
      'req_billing_scope_5',
      scopedBillId,
      { reason: 'Policy-approved waiver' },
    )
    const waivedDetail = await getBillDetail(
      { database: database as never },
      { id: 'user_bootstrap_admin', roles: ['administrator'] },
      scopedBillId,
    )
    const receipt = await getReceipt(
      { database: database as never },
      { id: 'user_customer_service_1', roles: ['customer_service_agent'] },
      waivedDetail.receipt!.id,
    )

    expect(invoice.invoice_number).toContain('INV-')
    expect(receipt.receipt_number).toContain('RCP-')

    await expect(getBillDetail(
      { database: database as never },
      { id: 'user_customer_service_1', roles: ['customer_service_agent'] },
      database.bills.find((bill) => bill.customer_id === 'customer_seed_2')!.id as string,
    )).rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' })
  })
})

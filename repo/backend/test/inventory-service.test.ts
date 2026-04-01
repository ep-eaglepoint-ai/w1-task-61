import { describe, expect, it } from 'vitest'

import type { AppRole } from '@leaseops/shared'

import {
  createInventoryMovement,
  getBalances,
  getPointInTimeBalance,
  getScopedSnapshots,
  getSnapshotDetail,
  resolveInventoryScan,
} from '../src/modules/inventory/service.js'

class FakeInventoryDatabase {
  private balances = new Map<string, number>([['item_portable_ac:bin_a01:in_stock:default', 25]])

  async query<T>(sql: string, values: unknown[] = []): Promise<T[]> {
    if (sql.includes('FROM items WHERE id = ?')) {
      return [
        {
          id: 'item_portable_ac',
          sku: 'RENT-AC-01',
          name: 'Portable Air Conditioner',
          tracking_mode: 'standard',
          unit_of_measure: 'ea',
          is_active: 1,
        },
      ] as T[]
    }

    if (sql.includes('FROM bins WHERE id = ? LIMIT 1')) {
      const binId = values[0] as string
      return [{ id: binId, zone_id: 'zone_a', name: binId }] as T[]
    }

    if (sql.includes('FROM reason_codes WHERE code = ?')) {
      return [{ id: 'reason_transfer', code: 'TRANSFER', description: 'Transfer', category: 'movement' }] as T[]
    }

    if (sql.includes('FROM inventory_balance_projections')) {
      const key = `${values[0]}:${values[1]}:${values[2]}:${values[3]}`
      const quantity = this.balances.get(key)
      return quantity === undefined
        ? ([] as T[])
        : ([{ item_id: values[0], bin_id: values[1], status: values[2], tracking_key: values[3], quantity }] as T[])
    }

    if (sql.includes('FROM item_scan_codes')) {
      const normalizedValue = values[0]
      if (normalizedValue === '0012345678905' || normalizedValue === 'RENT-AC-01') {
        return [{
          item_id: 'item_portable_ac',
          sku: 'RENT-AC-01',
          item_name: 'Portable Air Conditioner',
          tracking_mode: 'standard',
          unit_of_measure: 'ea',
          matched_by: normalizedValue === 'RENT-AC-01' ? 'sku' : 'barcode',
          matched_value: normalizedValue,
        }] as T[]
      }

      if (normalizedValue === 'AMB-LEASE-01') {
        return [
          {
            item_id: 'item_dehumidifier',
            sku: 'RENT-DH-01',
            item_name: 'Industrial Dehumidifier',
            tracking_mode: 'standard',
            unit_of_measure: 'ea',
            matched_by: 'barcode',
            matched_value: normalizedValue,
          },
          {
            item_id: 'item_portable_ac',
            sku: 'RENT-AC-01',
            item_name: 'Portable Air Conditioner',
            tracking_mode: 'standard',
            unit_of_measure: 'ea',
            matched_by: 'barcode',
            matched_value: normalizedValue,
          },
        ] as T[]
      }

      return []
    }

    return []
  }

  async execute(sql: string, values: unknown[] = []): Promise<void> {
    if (sql.includes('INSERT IGNORE INTO inventory_balance_projections')) {
      const key = `${values[0]}:${values[1]}:${values[2]}:${values[3]}`
      if (!this.balances.has(key)) {
        this.balances.set(key, 0)
      }
      return
    }

    if (sql.includes('INSERT INTO inventory_balance_projections')) {
      const key = `${values[0]}:${values[1]}:${values[2]}:${values[3]}`
      this.balances.set(key, Number(values[4]))
      return
    }
  }

  async transaction<T>(handler: (executor: FakeInventoryDatabase) => Promise<T>): Promise<T> {
    return handler(this)
  }
}

class FakeInventoryReadDatabase {
  balances = [
    {
      warehouse_id: 'warehouse_1',
      warehouse_name: 'Main Warehouse',
      zone_id: 'zone_1',
      zone_name: 'Zone A',
      bin_id: 'bin_a01',
      bin_name: 'A01',
      item_id: 'item_portable_ac',
      item_name: 'Portable Air Conditioner',
      sku: 'RENT-AC-01',
      key: 'item_portable_ac:bin_a01:issued:default',
      status: 'issued',
      tracking_key: 'default',
      quantity: 2,
    },
    {
      warehouse_id: 'warehouse_1',
      warehouse_name: 'Main Warehouse',
      zone_id: 'zone_1',
      zone_name: 'Zone A',
      bin_id: 'bin_a01',
      bin_name: 'A01',
      item_id: 'item_portable_ac',
      item_name: 'Portable Air Conditioner',
      sku: 'RENT-AC-01',
      key: 'item_portable_ac:bin_a01:in_stock:default',
      status: 'in_stock',
      tracking_key: 'default',
      quantity: 23,
    },
  ]

  ledger = [
    {
      id: 'movement_order_1',
      item_id: 'item_portable_ac',
      item_name: 'Portable Air Conditioner',
      sku: 'RENT-AC-01',
      quantity: 1,
      tracking_key: 'default',
      from_bin_id: 'bin_a01',
      from_bin_name: 'A01',
      from_zone_id: 'zone_1',
      from_zone_name: 'Zone A',
      from_warehouse_id: 'warehouse_1',
      from_warehouse_name: 'Main Warehouse',
      from_status: 'in_stock',
      to_bin_id: 'bin_a01',
      to_bin_name: 'A01',
      to_zone_id: 'zone_1',
      to_zone_name: 'Zone A',
      to_warehouse_id: 'warehouse_1',
      to_warehouse_name: 'Main Warehouse',
      to_status: 'issued',
      reason_code: 'ISSUE',
      reference_type: 'order',
      reference_id: 'order_owned',
      performed_by: 'user_customer_service_1',
      performed_at: '2026-04-01 09:00:00',
    },
    {
      id: 'movement_order_2',
      item_id: 'item_portable_ac',
      item_name: 'Portable Air Conditioner',
      sku: 'RENT-AC-01',
      quantity: 1,
      tracking_key: 'default',
      from_bin_id: 'bin_a01',
      from_bin_name: 'A01',
      from_zone_id: 'zone_1',
      from_zone_name: 'Zone A',
      from_warehouse_id: 'warehouse_1',
      from_warehouse_name: 'Main Warehouse',
      from_status: 'in_stock',
      to_bin_id: 'bin_a01',
      to_bin_name: 'A01',
      to_zone_id: 'zone_1',
      to_zone_name: 'Zone A',
      to_warehouse_id: 'warehouse_1',
      to_warehouse_name: 'Main Warehouse',
      to_status: 'issued',
      reason_code: 'ISSUE',
      reference_type: 'order',
      reference_id: 'order_other',
      performed_by: 'user_customer_service_2',
      performed_at: '2026-04-01 10:00:00',
    },
  ]

  snapshots = [
    {
      id: 'snapshot_1',
      created_at: '2026-04-01 08:30:00',
      created_by: 'user_bootstrap_admin',
      line_count: 2,
    },
  ]

  snapshotLines = [
    {
      snapshot_id: 'snapshot_1',
      item_id: 'item_portable_ac',
      item_name: 'Portable Air Conditioner',
      sku: 'RENT-AC-01',
      warehouse_id: 'warehouse_1',
      warehouse_name: 'Main Warehouse',
      zone_id: 'zone_1',
      zone_name: 'Zone A',
      bin_id: 'bin_a01',
      bin_name: 'A01',
      status: 'issued',
      tracking_key: 'default',
      quantity: 1,
    },
    {
      snapshot_id: 'snapshot_1',
      item_id: 'item_portable_ac',
      item_name: 'Portable Air Conditioner',
      sku: 'RENT-AC-01',
      warehouse_id: 'warehouse_1',
      warehouse_name: 'Main Warehouse',
      zone_id: 'zone_1',
      zone_name: 'Zone A',
      bin_id: 'bin_a01',
      bin_name: 'A01',
      status: 'in_stock',
      tracking_key: 'default',
      quantity: 24,
    },
  ]

  orders = [
    {
      id: 'order_owned',
      order_number: 'ORD-OWNED',
      customer_id: 'customer_1',
      customer_name: 'Customer Owned',
      status: 'fulfilled',
      payment_status: 'paid',
      scheduled_start_at: '2026-04-01 00:00:00',
      scheduled_end_at: '2026-04-05 00:00:00',
      total_minor: 10000,
      currency: 'USD',
      latest_ticket_status: 'closed',
      created_by: 'user_customer_service_1',
      created_at: '2026-04-01 07:00:00',
    },
    {
      id: 'order_other',
      order_number: 'ORD-OTHER',
      customer_id: 'customer_2',
      customer_name: 'Customer Other',
      status: 'fulfilled',
      payment_status: 'paid',
      scheduled_start_at: '2026-04-01 00:00:00',
      scheduled_end_at: '2026-04-05 00:00:00',
      total_minor: 10000,
      currency: 'USD',
      latest_ticket_status: 'closed',
      created_by: 'user_customer_service_2',
      created_at: '2026-04-01 07:30:00',
    },
  ]

  async query<T>(sql: string, values: unknown[] = []): Promise<T[]> {
    if (sql.includes('FROM inventory_balance_projections') && sql.includes('WHERE inventory_balance_projections.quantity > 0')) {
      return this.balances as T[]
    }

    if (sql.includes('FROM inventory_ledger_entries')) {
      return this.ledger.filter((entry) => {
        const after = values[0]
        const asOf = values.length > 1 ? values[1] : values[0]
        if (sql.includes('performed_at > ?') && typeof after === 'string' && entry.performed_at <= after) {
          return false
        }
        if (sql.includes('performed_at <= ?') && typeof asOf === 'string' && entry.performed_at > asOf) {
          return false
        }
        return true
      }) as T[]
    }

    if (sql.includes('FROM inventory_snapshots') && sql.includes('WHERE id = ?')) {
      return this.snapshots.filter((snapshot) => snapshot.id === values[0]) as T[]
    }

    if (sql.includes('FROM inventory_snapshots') && sql.includes('WHERE created_at <= ?')) {
      return this.snapshots.filter((snapshot) => snapshot.created_at <= String(values[0])) as T[]
    }

    if (sql.includes('FROM inventory_snapshots')) {
      return this.snapshots as T[]
    }

    if (sql.includes('FROM inventory_snapshot_lines')) {
      return this.snapshotLines.filter((line) => line.snapshot_id === values[0]) as T[]
    }

    if (sql.includes('FROM orders') && sql.includes('LEFT JOIN fulfillment_tickets AS latest_ticket')) {
      return this.orders as T[]
    }

    return []
  }

  async execute(): Promise<void> {}

  async transaction<T>(handler: (executor: FakeInventoryReadDatabase) => Promise<T>): Promise<T> {
    return handler(this)
  }
}

describe('inventory movement service', () => {
  it('moves stock and updates source and destination balances', async () => {
    const database = new FakeInventoryDatabase()

    const result = await createInventoryMovement(
      { database: database as never },
      'user_bootstrap_admin',
      'req_1',
      {
        item_id: 'item_portable_ac',
        quantity: 2,
        from_bin_id: 'bin_a01',
        from_status: 'in_stock',
        to_bin_id: 'bin_b01',
        to_status: 'in_transit',
        reason_code: 'TRANSFER',
      },
    )

    expect(result.source_balance).toBe(23)
    expect(result.destination_balance).toBe(2)
  })

  it('rejects a movement that would make the source balance negative', async () => {
    const database = new FakeInventoryDatabase()

    await expect(
      createInventoryMovement(
        { database: database as never },
        'user_bootstrap_admin',
        'req_2',
        {
          item_id: 'item_portable_ac',
          quantity: 999,
          from_bin_id: 'bin_a01',
          from_status: 'in_stock',
          to_bin_id: 'bin_b01',
          to_status: 'in_transit',
          reason_code: 'TRANSFER',
        },
      ),
    ).rejects.toMatchObject({
      code: 'INSUFFICIENT_STOCK',
      status: 409,
    })
  })

  it('applies repeated moves cumulatively and blocks the first overdraw attempt', async () => {
    const database = new FakeInventoryDatabase()

    await createInventoryMovement(
      { database: database as never },
      'user_bootstrap_admin',
      'req_repeat_1',
      {
        item_id: 'item_portable_ac',
        quantity: 10,
        from_bin_id: 'bin_a01',
        from_status: 'in_stock',
        to_bin_id: 'bin_b01',
        to_status: 'in_transit',
        reason_code: 'TRANSFER',
      },
    )

    const secondMove = await createInventoryMovement(
      { database: database as never },
      'user_bootstrap_admin',
      'req_repeat_2',
      {
        item_id: 'item_portable_ac',
        quantity: 15,
        from_bin_id: 'bin_a01',
        from_status: 'in_stock',
        to_bin_id: 'bin_b01',
        to_status: 'in_transit',
        reason_code: 'TRANSFER',
      },
    )

    expect(secondMove.source_balance).toBe(0)

    await expect(createInventoryMovement(
      { database: database as never },
      'user_bootstrap_admin',
      'req_repeat_3',
      {
        item_id: 'item_portable_ac',
        quantity: 1,
        from_bin_id: 'bin_a01',
        from_status: 'in_stock',
        to_bin_id: 'bin_b01',
        to_status: 'in_transit',
        reason_code: 'TRANSFER',
      },
    )).rejects.toMatchObject({ status: 409, code: 'INSUFFICIENT_STOCK' })
  })

  it('parses barcode and sku scans and reports ambiguous or invalid matches', async () => {
    const database = new FakeInventoryDatabase()

    await expect(resolveInventoryScan({ database: database as never }, ']C10012345678905')).resolves.toMatchObject({
      result: 'matched',
      parsed_kind: 'barcode',
      matches: [{ item_id: 'item_portable_ac' }],
    })

    await expect(resolveInventoryScan({ database: database as never }, 'SKU:RENT-AC-01')).resolves.toMatchObject({
      result: 'matched',
      parsed_kind: 'sku',
      matches: [{ item_id: 'item_portable_ac' }],
    })

    await expect(resolveInventoryScan({ database: database as never }, 'AMB-LEASE-01')).resolves.toMatchObject({
      result: 'ambiguous',
      matches: [{ item_id: 'item_dehumidifier' }, { item_id: 'item_portable_ac' }],
    })

    await expect(resolveInventoryScan({ database: database as never }, '???')).resolves.toMatchObject({
      result: 'invalid',
      matches: [],
    })
  })

  it('limits inventory reads for customer-service actors to order-linked issued stock they own', async () => {
    const database = new FakeInventoryReadDatabase()
    const actor = { id: 'user_customer_service_1', roles: ['customer_service_agent'] as AppRole[] }

    const balances = await getBalances({ database: database as never }, actor)
    const snapshots = await getScopedSnapshots({ database: database as never }, actor)
    const detail = await getSnapshotDetail({ database: database as never }, actor, 'snapshot_1')

    expect(balances).toHaveLength(1)
    expect(balances[0]?.status).toBe('issued')
    expect(snapshots).toEqual([
      expect.objectContaining({ id: 'snapshot_1', line_count: 1 }),
    ])
    expect(detail.lines).toHaveLength(1)
    expect(detail.lines[0]?.status).toBe('issued')
  })

  it('reconstructs point-in-time balances from snapshot baseline plus ledger replay', async () => {
    const database = new FakeInventoryReadDatabase()

    const balances = await getPointInTimeBalance(
      { database: database as never },
      { id: 'user_bootstrap_admin', roles: ['administrator'] as AppRole[] },
      '2026-04-01T10:30:00.000Z',
    )

    expect(balances).toEqual(expect.arrayContaining([
      expect.objectContaining({ status: 'issued', quantity: 3, as_of: '2026-04-01T10:30:00.000Z' }),
    ]))
  })
})

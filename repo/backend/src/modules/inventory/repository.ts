import type {
  InventoryBalanceSummary,
  InventoryItemSummary,
  InventoryLedgerEntrySummary,
  InventorySnapshotLineSummary,
  InventoryScanMatch,
  InventorySnapshotSummary,
  LocationTreeWarehouse,
} from '@leaseops/shared'

import type { DatabaseExecutor } from '../../db/client.js'

export interface ItemRecord {
  id: string
  sku: string
  name: string
  tracking_mode: 'standard' | 'batch' | 'serial'
  unit_of_measure: string
  is_active: number
}

export interface BalanceProjectionRecord {
  item_id: string
  bin_id: string
  status: string
  tracking_key: string
  quantity: number
}

export interface BalanceProjectionInput {
  itemId: string
  binId: string
  status: string
  trackingKey: string
}

export interface ReasonCodeRecord {
  id: string
  code: string
  description: string
  category: string
}

export interface InventorySnapshotLineRecord extends InventorySnapshotLineSummary {}

export interface InventoryLedgerEntryRecord extends InventoryLedgerEntrySummary {
  from_warehouse_id: string | null
  from_warehouse_name: string | null
  from_zone_id: string | null
  from_zone_name: string | null
  to_warehouse_id: string | null
  to_warehouse_name: string | null
  to_zone_id: string | null
  to_zone_name: string | null
}

export async function searchItemsByScanKey(database: DatabaseExecutor, normalizedValue: string): Promise<InventoryScanMatch[]> {
  return database.query<InventoryScanMatch>(
    `SELECT DISTINCT
      items.id AS item_id,
      items.sku,
      items.name AS item_name,
      items.tracking_mode,
      items.unit_of_measure,
      matches.matched_by,
      matches.matched_value
     FROM (
       SELECT item_id, 'barcode' AS matched_by, scan_value AS matched_value
       FROM item_scan_codes
       WHERE normalized_value = ?
       UNION ALL
       SELECT id AS item_id, 'sku' AS matched_by, sku AS matched_value
       FROM items
       WHERE UPPER(sku) = ? AND is_active = 1
     ) AS matches
     INNER JOIN items ON items.id = matches.item_id
     WHERE items.is_active = 1
     ORDER BY items.name ASC, matches.matched_by ASC`,
    [normalizedValue, normalizedValue],
  )
}

export async function listLocationTree(database: DatabaseExecutor): Promise<LocationTreeWarehouse[]> {
  const warehouses = await database.query<{ warehouse_id: string; warehouse_code: string; warehouse_name: string }>(
    'SELECT id AS warehouse_id, code AS warehouse_code, name AS warehouse_name FROM warehouses ORDER BY name ASC',
  )
  const zones = await database.query<{
    zone_id: string
    warehouse_id: string
    zone_code: string
    zone_name: string
  }>('SELECT id AS zone_id, warehouse_id, code AS zone_code, name AS zone_name FROM zones ORDER BY name ASC')
  const bins = await database.query<{ bin_id: string; zone_id: string; bin_code: string; bin_name: string }>(
    'SELECT id AS bin_id, zone_id, code AS bin_code, name AS bin_name FROM bins ORDER BY name ASC',
  )

  return warehouses.map((warehouse) => ({
    id: warehouse.warehouse_id,
    code: warehouse.warehouse_code,
    name: warehouse.warehouse_name,
    zones: zones
      .filter((zone) => zone.warehouse_id === warehouse.warehouse_id)
      .map((zone) => ({
        id: zone.zone_id,
        code: zone.zone_code,
        name: zone.zone_name,
        bins: bins
          .filter((bin) => bin.zone_id === zone.zone_id)
          .map((bin) => ({
            id: bin.bin_id,
            code: bin.bin_code,
            name: bin.bin_name,
          })),
      })),
  }))
}

export async function listItems(database: DatabaseExecutor): Promise<InventoryItemSummary[]> {
  return database.query<InventoryItemSummary>(
    `SELECT id, sku, name, tracking_mode, unit_of_measure
     FROM items
     WHERE is_active = 1
     ORDER BY name ASC`,
  )
}

export async function findItemById(database: DatabaseExecutor, itemId: string): Promise<ItemRecord | null> {
  const rows = await database.query<ItemRecord>(
    'SELECT id, sku, name, tracking_mode, unit_of_measure, is_active FROM items WHERE id = ? LIMIT 1',
    [itemId],
  )

  return rows[0] ?? null
}

export async function findReasonCodeByCode(database: DatabaseExecutor, code: string): Promise<ReasonCodeRecord | null> {
  const rows = await database.query<ReasonCodeRecord>(
    'SELECT id, code, description, category FROM reason_codes WHERE code = ? LIMIT 1',
    [code],
  )

  return rows[0] ?? null
}

export async function findBinById(
  database: DatabaseExecutor,
  binId: string,
): Promise<{ id: string; zone_id: string; name: string } | null> {
  const rows = await database.query<{ id: string; zone_id: string; name: string }>(
    'SELECT id, zone_id, name FROM bins WHERE id = ? LIMIT 1',
    [binId],
  )

  return rows[0] ?? null
}

export async function getBalanceProjection(
  database: DatabaseExecutor,
  input: BalanceProjectionInput,
): Promise<BalanceProjectionRecord | null> {
  const rows = await database.query<BalanceProjectionRecord>(
    `SELECT item_id, bin_id, status, tracking_key, quantity
     FROM inventory_balance_projections
     WHERE item_id = ? AND bin_id = ? AND status = ? AND tracking_key = ?
     LIMIT 1`,
    [input.itemId, input.binId, input.status, input.trackingKey],
  )

  return rows[0] ?? null
}

export async function ensureBalanceProjectionExists(
  database: DatabaseExecutor,
  input: BalanceProjectionInput,
): Promise<void> {
  await database.execute(
    `INSERT IGNORE INTO inventory_balance_projections (item_id, bin_id, status, tracking_key, quantity)
     VALUES (?, ?, ?, ?, 0)`,
    [input.itemId, input.binId, input.status, input.trackingKey],
  )
}

export async function getBalanceProjectionForUpdate(
  database: DatabaseExecutor,
  input: BalanceProjectionInput,
): Promise<BalanceProjectionRecord | null> {
  const rows = await database.query<BalanceProjectionRecord>(
    `SELECT item_id, bin_id, status, tracking_key, quantity
     FROM inventory_balance_projections
     WHERE item_id = ? AND bin_id = ? AND status = ? AND tracking_key = ?
     LIMIT 1
     FOR UPDATE`,
    [input.itemId, input.binId, input.status, input.trackingKey],
  )

  return rows[0] ?? null
}

export async function upsertBalanceProjection(
  database: DatabaseExecutor,
  input: { itemId: string; binId: string; status: string; trackingKey: string; quantity: number },
): Promise<void> {
  await database.execute(
    `INSERT INTO inventory_balance_projections (item_id, bin_id, status, tracking_key, quantity)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE quantity = VALUES(quantity)`,
    [input.itemId, input.binId, input.status, input.trackingKey, input.quantity],
  )
}

export async function createLedgerEntry(
  database: DatabaseExecutor,
  input: {
    id: string
    itemId: string
    quantity: number
    trackingKey: string
    fromBinId: string | null
    fromStatus: string | null
    toBinId: string | null
    toStatus: string | null
    reasonCodeId: string
    referenceType: string | null
    referenceId: string | null
    performedBy: string
    note: string | null
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO inventory_ledger_entries (
      id,
      item_id,
      quantity,
      tracking_key,
      from_bin_id,
      from_status,
      to_bin_id,
      to_status,
      reason_code_id,
      reference_type,
      reference_id,
      performed_by,
      note
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.itemId,
      input.quantity,
      input.trackingKey,
      input.fromBinId,
      input.fromStatus,
      input.toBinId,
      input.toStatus,
      input.reasonCodeId,
      input.referenceType,
      input.referenceId,
      input.performedBy,
      input.note,
    ],
  )
}

export async function listBalances(database: DatabaseExecutor): Promise<InventoryBalanceSummary[]> {
  return database.query<InventoryBalanceSummary>(
    `SELECT
      warehouses.id AS warehouse_id,
      warehouses.name AS warehouse_name,
      zones.id AS zone_id,
      zones.name AS zone_name,
      bins.id AS bin_id,
      bins.name AS bin_name,
      items.id AS item_id,
      items.name AS item_name,
      items.sku AS sku,
      CONCAT(inventory_balance_projections.item_id, ':', inventory_balance_projections.bin_id, ':', inventory_balance_projections.status, ':', inventory_balance_projections.tracking_key) AS \`key\`,
      inventory_balance_projections.status,
      inventory_balance_projections.tracking_key,
      inventory_balance_projections.quantity
     FROM inventory_balance_projections
     INNER JOIN bins ON bins.id = inventory_balance_projections.bin_id
     INNER JOIN zones ON zones.id = bins.zone_id
     INNER JOIN warehouses ON warehouses.id = zones.warehouse_id
     INNER JOIN items ON items.id = inventory_balance_projections.item_id
     WHERE inventory_balance_projections.quantity > 0
     ORDER BY warehouses.name ASC, zones.name ASC, bins.name ASC, items.name ASC`,
  )
}

export async function listLedgerEntries(
  database: DatabaseExecutor,
  options: { asOf?: string; after?: string; order?: 'asc' | 'desc'; limit?: number } = {},
): Promise<InventoryLedgerEntryRecord[]> {
  const values: unknown[] = []
  const where: string[] = []

  if (options.after) {
    where.push('inventory_ledger_entries.performed_at > ?')
    values.push(options.after)
  }

  if (options.asOf) {
    where.push('inventory_ledger_entries.performed_at <= ?')
    values.push(options.asOf)
  }

  const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''
  const orderDirection = options.order === 'asc' ? 'ASC' : 'DESC'
  const limitClause = options.limit ? `LIMIT ${Math.max(options.limit, 1)}` : ''

  return database.query<InventoryLedgerEntryRecord>(
    `SELECT
      inventory_ledger_entries.id,
      inventory_ledger_entries.item_id,
      items.name AS item_name,
      items.sku,
      inventory_ledger_entries.quantity,
      inventory_ledger_entries.tracking_key,
      inventory_ledger_entries.from_bin_id,
      from_bins.name AS from_bin_name,
      from_zones.id AS from_zone_id,
      from_zones.name AS from_zone_name,
      from_warehouses.id AS from_warehouse_id,
      from_warehouses.name AS from_warehouse_name,
      inventory_ledger_entries.from_status,
      inventory_ledger_entries.to_bin_id,
      to_bins.name AS to_bin_name,
      to_zones.id AS to_zone_id,
      to_zones.name AS to_zone_name,
      to_warehouses.id AS to_warehouse_id,
      to_warehouses.name AS to_warehouse_name,
      inventory_ledger_entries.to_status,
      reason_codes.code AS reason_code,
      inventory_ledger_entries.reference_type,
      inventory_ledger_entries.reference_id,
      inventory_ledger_entries.performed_by,
      inventory_ledger_entries.performed_at,
      inventory_ledger_entries.performed_by
     FROM inventory_ledger_entries
     INNER JOIN items ON items.id = inventory_ledger_entries.item_id
     INNER JOIN reason_codes ON reason_codes.id = inventory_ledger_entries.reason_code_id
     LEFT JOIN bins AS from_bins ON from_bins.id = inventory_ledger_entries.from_bin_id
     LEFT JOIN zones AS from_zones ON from_zones.id = from_bins.zone_id
     LEFT JOIN warehouses AS from_warehouses ON from_warehouses.id = from_zones.warehouse_id
     LEFT JOIN bins AS to_bins ON to_bins.id = inventory_ledger_entries.to_bin_id
     LEFT JOIN zones AS to_zones ON to_zones.id = to_bins.zone_id
     LEFT JOIN warehouses AS to_warehouses ON to_warehouses.id = to_zones.warehouse_id
     ${whereClause}
     ORDER BY inventory_ledger_entries.performed_at ${orderDirection}, inventory_ledger_entries.id ${orderDirection}
     ${limitClause}`,
    values,
  )
}

export async function createSnapshot(database: DatabaseExecutor, snapshotId: string, createdBy: string): Promise<void> {
  await database.execute('INSERT INTO inventory_snapshots (id, created_by, line_count) VALUES (?, ?, 0)', [snapshotId, createdBy])
  await database.execute(
    `INSERT INTO inventory_snapshot_lines (snapshot_id, item_id, bin_id, status, tracking_key, quantity)
     SELECT ?, item_id, bin_id, status, tracking_key, quantity
     FROM inventory_balance_projections
     WHERE quantity > 0`,
    [snapshotId],
  )
  await database.execute(
    `UPDATE inventory_snapshots
     SET line_count = (SELECT COUNT(*) FROM inventory_snapshot_lines WHERE snapshot_id = ?)
     WHERE id = ?`,
    [snapshotId, snapshotId],
  )
}

export async function listSnapshots(database: DatabaseExecutor): Promise<InventorySnapshotSummary[]> {
  return database.query<InventorySnapshotSummary>(
    `SELECT id, created_at, created_by, line_count
     FROM inventory_snapshots
     ORDER BY created_at DESC`,
  )
}

export async function findSnapshotById(database: DatabaseExecutor, snapshotId: string): Promise<InventorySnapshotSummary | null> {
  const rows = await database.query<InventorySnapshotSummary>(
    `SELECT id, created_at, created_by, line_count
     FROM inventory_snapshots
     WHERE id = ?
     LIMIT 1`,
    [snapshotId],
  )

  return rows[0] ?? null
}

export async function findLatestSnapshotBefore(database: DatabaseExecutor, asOf: string): Promise<InventorySnapshotSummary | null> {
  const rows = await database.query<InventorySnapshotSummary>(
    `SELECT id, created_at, created_by, line_count
     FROM inventory_snapshots
     WHERE created_at <= ?
     ORDER BY created_at DESC
     LIMIT 1`,
    [asOf],
  )

  return rows[0] ?? null
}

export async function listSnapshotLines(database: DatabaseExecutor, snapshotId: string): Promise<InventorySnapshotLineRecord[]> {
  return database.query<InventorySnapshotLineRecord>(
    `SELECT
       inventory_snapshot_lines.item_id,
       items.name AS item_name,
       items.sku,
       warehouses.id AS warehouse_id,
       warehouses.name AS warehouse_name,
       zones.id AS zone_id,
       zones.name AS zone_name,
       bins.id AS bin_id,
       bins.name AS bin_name,
       inventory_snapshot_lines.status,
       inventory_snapshot_lines.tracking_key,
       inventory_snapshot_lines.quantity
     FROM inventory_snapshot_lines
     INNER JOIN items ON items.id = inventory_snapshot_lines.item_id
     INNER JOIN bins ON bins.id = inventory_snapshot_lines.bin_id
     INNER JOIN zones ON zones.id = bins.zone_id
     INNER JOIN warehouses ON warehouses.id = zones.warehouse_id
     WHERE inventory_snapshot_lines.snapshot_id = ?
     ORDER BY warehouses.name ASC, zones.name ASC, bins.name ASC, items.name ASC`,
    [snapshotId],
  )
}

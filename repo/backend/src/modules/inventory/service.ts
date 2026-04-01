import type {
  AuthenticatedUser,
  InventoryBalanceSummary,
  InventoryItemSummary,
  InventoryLedgerEntrySummary,
  InventoryMovementPayload,
  InventoryMovementResult,
  InventoryPointInTimeBalanceResult,
  InventoryScanResult,
  InventorySnapshotDetail,
  InventorySnapshotLineSummary,
  InventorySnapshotSummary,
  LocationTreeWarehouse,
} from '@leaseops/shared'

import type { DatabaseExecutor } from '../../db/client.js'
import type { DatabaseClient } from '../../db/client.js'
import { HttpError } from '../../lib/http-error.js'
import {
  canReadInventoryForOrder,
  hasFullInventoryRead,
  type ScopeActor,
} from '../auth/access-scope.js'
import { writeAuditLog } from '../audit/service.js'
import { listOrderSummaryRecords } from '../orders/repository.js'
import { inventoryStatuses, trackingModes } from './constants.js'
import {
  createLedgerEntry,
  createSnapshot,
  ensureBalanceProjectionExists,
  findBinById,
  findItemById,
  findLatestSnapshotBefore,
  findSnapshotById,
  findReasonCodeByCode,
  getBalanceProjectionForUpdate,
  listBalances,
  listLedgerEntries,
  listItems,
  listLocationTree,
  listSnapshotLines,
  listSnapshots,
  searchItemsByScanKey,
  upsertBalanceProjection,
  type InventoryLedgerEntryRecord,
} from './repository.js'

export interface InventoryServiceContext {
  database: DatabaseClient
}

const limitedInventoryStatuses = new Set(['issued', 'in_transit', 'scrapped'])

type InventoryReadActor = Pick<AuthenticatedUser, 'id' | 'roles'> | ScopeActor

function toScopeActor(actor: InventoryReadActor): ScopeActor {
  return 'userId' in actor
    ? actor
    : {
        userId: actor.id,
        roles: actor.roles,
      }
}

function toDatabaseTimestamp(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value)

  if (Number.isNaN(date.getTime())) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'as_of must be a valid ISO timestamp.')
  }

  return date.toISOString().slice(0, 19).replace('T', ' ')
}

function makeInventoryKey(input: { item_id: string; bin_id: string; status: string; tracking_key: string }) {
  return `${input.item_id}:${input.bin_id}:${input.status}:${input.tracking_key}`
}

function makeBalanceProjectionLockKey(input: { itemId: string; binId: string; status: string; trackingKey: string }) {
  return `${input.itemId}:${input.binId}:${input.status}:${input.trackingKey}`
}

function shouldReplayStatus(scopeActor: ScopeActor, status: string | null): boolean {
  if (!status) {
    return false
  }

  return hasFullInventoryRead(scopeActor) || limitedInventoryStatuses.has(status)
}

interface InventoryReadScope {
  fullAccess: boolean
  scopeActor: ScopeActor
  visibleOrderIds: Set<string>
  visibleKeys: Set<string>
}

async function buildInventoryReadScope(
  context: InventoryServiceContext,
  actor: InventoryReadActor,
): Promise<InventoryReadScope> {
  const scopeActor = toScopeActor(actor)

  if (hasFullInventoryRead(scopeActor)) {
    return {
      fullAccess: true,
      scopeActor,
      visibleOrderIds: new Set(),
      visibleKeys: new Set(),
    }
  }

  const orders = await listOrderSummaryRecords(context.database)
  const visibleOrderIds = new Set(
    orders.filter((order) => canReadInventoryForOrder(scopeActor, order)).map((order) => order.id),
  )

  if (visibleOrderIds.size === 0) {
    return {
      fullAccess: false,
      scopeActor,
      visibleOrderIds,
      visibleKeys: new Set(),
    }
  }

  const ledger = await listLedgerEntries(context.database)
  const visibleKeys = new Set<string>()

  for (const entry of ledger) {
    if (entry.reference_type !== 'order' || !entry.reference_id || !visibleOrderIds.has(entry.reference_id)) {
      continue
    }

    if (entry.from_bin_id && shouldReplayStatus(scopeActor, entry.from_status)) {
      visibleKeys.add(makeInventoryKey({
        item_id: entry.item_id,
        bin_id: entry.from_bin_id,
        status: entry.from_status!,
        tracking_key: entry.tracking_key,
      }))
    }

    if (entry.to_bin_id && shouldReplayStatus(scopeActor, entry.to_status)) {
      visibleKeys.add(makeInventoryKey({
        item_id: entry.item_id,
        bin_id: entry.to_bin_id,
        status: entry.to_status!,
        tracking_key: entry.tracking_key,
      }))
    }
  }

  return {
    fullAccess: false,
    scopeActor,
    visibleOrderIds,
    visibleKeys,
  }
}

function filterBalancesByScope(scope: InventoryReadScope, balances: InventoryBalanceSummary[]) {
  if (scope.fullAccess) {
    return balances
  }

  return balances.filter((balance) =>
    limitedInventoryStatuses.has(balance.status) && scope.visibleKeys.has(balance.key),
  )
}

function filterLedgerByScope<T extends Pick<InventoryLedgerEntrySummary, 'reference_type' | 'reference_id'>>(
  scope: InventoryReadScope,
  ledger: T[],
) {
  if (scope.fullAccess) {
    return ledger
  }

  return ledger.filter((entry) =>
    entry.reference_type === 'order'
    && entry.reference_id != null
    && scope.visibleOrderIds.has(entry.reference_id),
  )
}

function filterSnapshotLinesByScope(scope: InventoryReadScope, lines: InventorySnapshotLineSummary[]) {
  if (scope.fullAccess) {
    return lines
  }

  return lines.filter((line) =>
    limitedInventoryStatuses.has(line.status)
    && scope.visibleKeys.has(makeInventoryKey(line)),
  )
}

function createPointInTimeLine(
  asOf: string,
  input: InventorySnapshotLineSummary,
): InventoryPointInTimeBalanceResult {
  return {
    ...input,
    as_of: asOf,
  }
}

export async function getLocationTree(context: InventoryServiceContext): Promise<LocationTreeWarehouse[]> {
  return listLocationTree(context.database)
}

export async function getItems(context: InventoryServiceContext): Promise<InventoryItemSummary[]> {
  return listItems(context.database)
}

export async function getBalances(
  context: InventoryServiceContext,
  actor: InventoryReadActor,
): Promise<InventoryBalanceSummary[]> {
  const [scope, balances] = await Promise.all([
    buildInventoryReadScope(context, actor),
    listBalances(context.database),
  ])

  return filterBalancesByScope(scope, balances)
}

export async function getLedgerHistory(
  context: InventoryServiceContext,
  actor: InventoryReadActor,
): Promise<InventoryLedgerEntrySummary[]> {
  const scope = await buildInventoryReadScope(context, actor)
  const ledger = await listLedgerEntries(context.database, {
    order: 'desc',
    limit: scope.fullAccess ? 50 : 500,
  })

  return filterLedgerByScope(scope, ledger).slice(0, 50)
}

function parseScanInput(scanInput: string): Pick<InventoryScanResult, 'normalized_scan' | 'parsed_kind'> {
  const trimmed = scanInput.trim()
  const gs1Barcode = trimmed.startsWith(']C1') ? trimmed.slice(3) : trimmed
  const explicitSku = /^SKU:/i.test(trimmed)
  const explicitBarcode = /^BARCODE:/i.test(trimmed)
  const candidate = explicitSku || explicitBarcode ? trimmed.split(':').slice(1).join(':').trim() : gs1Barcode
  const normalized = candidate.replace(/\s+/g, '').toUpperCase()

  if (!normalized) {
    return { normalized_scan: '', parsed_kind: 'unknown' }
  }

  if (explicitBarcode || /^\d{8,18}$/.test(normalized)) {
    return { normalized_scan: normalized, parsed_kind: 'barcode' }
  }

  if (explicitSku || /^[A-Z0-9][A-Z0-9-_.]*$/.test(normalized)) {
    return { normalized_scan: normalized, parsed_kind: 'sku' }
  }

  return { normalized_scan: normalized, parsed_kind: 'unknown' }
}

export async function resolveInventoryScan(
  context: InventoryServiceContext,
  scanInput: string,
): Promise<InventoryScanResult> {
  const parsed = parseScanInput(scanInput)

  if (!parsed.normalized_scan || parsed.parsed_kind === 'unknown') {
    return {
      result: 'invalid',
      parsed_kind: parsed.parsed_kind,
      normalized_scan: parsed.normalized_scan,
      message: 'Scanner input could not be recognized as a barcode or SKU.',
      matches: [],
    }
  }

  const matches = await searchItemsByScanKey(context.database, parsed.normalized_scan)

  if (matches.length === 0) {
    return {
      result: 'invalid',
      parsed_kind: parsed.parsed_kind,
      normalized_scan: parsed.normalized_scan,
      message: `No inventory item is registered for ${parsed.parsed_kind.toUpperCase()} ${parsed.normalized_scan}.`,
      matches: [],
    }
  }

  if (matches.length > 1) {
    return {
      result: 'ambiguous',
      parsed_kind: parsed.parsed_kind,
      normalized_scan: parsed.normalized_scan,
      message: `Scan ${parsed.normalized_scan} matches multiple inventory items. Choose the correct item before moving stock.`,
      matches,
    }
  }

  return {
    result: 'matched',
    parsed_kind: parsed.parsed_kind,
    normalized_scan: parsed.normalized_scan,
    message: `Matched ${matches[0]!.item_name} from ${matches[0]!.matched_by.toUpperCase()} scan ${parsed.normalized_scan}.`,
    matches,
  }
}

export async function createInventoryMovement(
  context: InventoryServiceContext,
  actorId: string,
  correlationId: string,
  payload: InventoryMovementPayload,
): Promise<InventoryMovementResult> {
  return context.database.transaction(async (tx) =>
    commitInventoryMovement(tx, actorId, correlationId, payload),
  )
}

export async function commitInventoryMovement(
  database: DatabaseExecutor,
  actorId: string,
  correlationId: string,
  payload: InventoryMovementPayload,
): Promise<InventoryMovementResult> {
  if (!payload.item_id || !payload.from_bin_id || !payload.to_bin_id || !payload.reason_code) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Item, source bin, destination bin, and reason code are required.')
  }

  if (!inventoryStatuses.includes(payload.from_status) || !inventoryStatuses.includes(payload.to_status)) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Inventory status is invalid.')
  }

  if (payload.quantity <= 0) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Quantity must be greater than zero.')
  }

  const trackingKey = payload.tracking_key?.trim() || 'default'
  const item = await findItemById(database, payload.item_id)

  if (!item || !trackingModes.includes(item.tracking_mode)) {
    throw new HttpError(404, 'NOT_FOUND', 'Inventory item was not found.')
  }

  if (item.tracking_mode === 'serial' && payload.quantity !== 1) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Serial-tracked items must move in quantity 1.')
  }

  const [fromBin, toBin, reasonCode] = await Promise.all([
    findBinById(database, payload.from_bin_id),
    findBinById(database, payload.to_bin_id),
    findReasonCodeByCode(database, payload.reason_code),
  ])

  if (!fromBin || !toBin) {
    throw new HttpError(404, 'NOT_FOUND', 'One or more bins were not found.')
  }

  if (!reasonCode) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Reason code is invalid.')
  }

  const sourceBalanceInput = {
    itemId: payload.item_id,
    binId: payload.from_bin_id,
    status: payload.from_status,
    trackingKey,
  }
  const destinationBalanceInput = {
    itemId: payload.item_id,
    binId: payload.to_bin_id,
    status: payload.to_status,
    trackingKey,
  }

  const lockInputs = [sourceBalanceInput, destinationBalanceInput]
    .sort((left, right) => makeBalanceProjectionLockKey(left).localeCompare(makeBalanceProjectionLockKey(right)))
    .filter((input, index, all) => index === 0 || makeBalanceProjectionLockKey(input) !== makeBalanceProjectionLockKey(all[index - 1]!))

  for (const input of lockInputs) {
    await ensureBalanceProjectionExists(database, input)
  }

  const lockedBalances = new Map<string, number>()

  for (const input of lockInputs) {
    const projection = await getBalanceProjectionForUpdate(database, input)
    lockedBalances.set(makeBalanceProjectionLockKey(input), Number(projection?.quantity ?? 0))
  }

  const available = lockedBalances.get(makeBalanceProjectionLockKey(sourceBalanceInput)) ?? 0

  if (available < payload.quantity) {
    throw new HttpError(409, 'INSUFFICIENT_STOCK', 'Inventory move would make the source balance negative.', {
      available_qty: available,
      requested_qty: payload.quantity,
      shortfall_qty: payload.quantity - available,
      from_bin_id: payload.from_bin_id,
      item_id: payload.item_id,
    })
  }

  const sourceBalance = available - payload.quantity
  const destinationBalance = (lockedBalances.get(makeBalanceProjectionLockKey(destinationBalanceInput)) ?? 0) + payload.quantity
  const movementId = `movement_${crypto.randomUUID()}`

  await upsertBalanceProjection(database, {
    itemId: payload.item_id,
    binId: payload.from_bin_id,
    status: payload.from_status,
    trackingKey,
    quantity: sourceBalance,
  })

  await upsertBalanceProjection(database, {
    itemId: payload.item_id,
    binId: payload.to_bin_id,
    status: payload.to_status,
    trackingKey,
    quantity: destinationBalance,
  })

  await createLedgerEntry(database, {
    id: movementId,
    itemId: payload.item_id,
    quantity: payload.quantity,
    trackingKey,
    fromBinId: payload.from_bin_id,
    fromStatus: payload.from_status,
    toBinId: payload.to_bin_id,
    toStatus: payload.to_status,
    reasonCodeId: reasonCode.id,
    referenceType: payload.reference?.type ?? null,
    referenceId: payload.reference?.id ?? null,
    performedBy: actorId,
    note: null,
  })

  await writeAuditLog(database, {
    eventType: 'inventory.move.created',
    action: 'inventory.move',
    actorId,
    resourceType: 'inventory_movement',
    resourceId: movementId,
    summary: `Moved ${payload.quantity} of ${item.sku} from ${payload.from_status} to ${payload.to_status}.`,
    correlationId,
    metadata: {
      item_id: payload.item_id,
      from_bin_id: payload.from_bin_id,
      to_bin_id: payload.to_bin_id,
      quantity: payload.quantity,
    },
  })

  return {
    movement_id: movementId,
    item_id: payload.item_id,
    quantity: payload.quantity,
    source_balance: sourceBalance,
    destination_balance: destinationBalance,
  }
}

export async function runInventorySnapshot(
  context: InventoryServiceContext,
  actorId: string,
  correlationId: string,
): Promise<InventorySnapshotSummary> {
  const snapshotId = `snapshot_${crypto.randomUUID()}`

  await context.database.transaction(async (tx) => {
    await createSnapshot(tx, snapshotId, actorId)
    await writeAuditLog(tx, {
      eventType: 'inventory.snapshot.completed',
      action: 'inventory.snapshot.create',
      actorId,
      resourceType: 'inventory_snapshot',
      resourceId: snapshotId,
      summary: 'Created inventory snapshot.',
      correlationId,
    })
  })

  const snapshots = await listSnapshots(context.database)
  const snapshot = snapshots.find((entry) => entry.id === snapshotId)

  if (!snapshot) {
    throw new HttpError(500, 'INTERNAL_ERROR', 'Inventory snapshot was not created as expected.', undefined, true)
  }

  return snapshot
}

export async function getSnapshots(context: InventoryServiceContext): Promise<InventorySnapshotSummary[]> {
  return listSnapshots(context.database)
}

export async function getScopedSnapshots(
  context: InventoryServiceContext,
  actor: InventoryReadActor,
): Promise<InventorySnapshotSummary[]> {
  const scope = await buildInventoryReadScope(context, actor)
  const snapshots = await listSnapshots(context.database)

  if (scope.fullAccess) {
    return snapshots
  }

  const visibleSnapshots: InventorySnapshotSummary[] = []

  for (const snapshot of snapshots) {
    const lines = filterSnapshotLinesByScope(scope, await listSnapshotLines(context.database, snapshot.id))

    if (lines.length > 0) {
      visibleSnapshots.push({
        ...snapshot,
        line_count: lines.length,
      })
    }
  }

  return visibleSnapshots
}

export async function getSnapshotDetail(
  context: InventoryServiceContext,
  actor: InventoryReadActor,
  snapshotId: string,
): Promise<InventorySnapshotDetail> {
  const snapshot = await findSnapshotById(context.database, snapshotId)

  if (!snapshot) {
    throw new HttpError(404, 'NOT_FOUND', 'Inventory snapshot was not found.')
  }

  const scope = await buildInventoryReadScope(context, actor)
  const lines = filterSnapshotLinesByScope(scope, await listSnapshotLines(context.database, snapshotId))

  if (!scope.fullAccess && lines.length === 0) {
    throw new HttpError(404, 'NOT_FOUND', 'Inventory snapshot was not found.')
  }

  return {
    ...snapshot,
    line_count: lines.length,
    lines,
  }
}

export async function getPointInTimeBalance(
  context: InventoryServiceContext,
  actor: InventoryReadActor,
  asOf: string,
): Promise<InventoryPointInTimeBalanceResult[]> {
  const asOfDb = toDatabaseTimestamp(asOf)
  const scope = await buildInventoryReadScope(context, actor)
  const baseline = await findLatestSnapshotBefore(context.database, asOfDb)
  const balanceMap = new Map<string, InventoryPointInTimeBalanceResult>()

  if (baseline) {
    const baselineLines = filterSnapshotLinesByScope(scope, await listSnapshotLines(context.database, baseline.id))

    for (const line of baselineLines) {
      balanceMap.set(makeInventoryKey(line), createPointInTimeLine(asOf, line))
    }
  }

  const replayEntries: InventoryLedgerEntryRecord[] = filterLedgerByScope(
    scope,
    await listLedgerEntries(context.database, {
      after: baseline?.created_at,
      asOf: asOfDb,
      order: 'asc',
    }),
  )

  for (const entry of replayEntries) {
    if (entry.from_bin_id && shouldReplayStatus(scope.scopeActor, entry.from_status)) {
      const key = makeInventoryKey({
        item_id: entry.item_id,
        bin_id: entry.from_bin_id,
        status: entry.from_status!,
        tracking_key: entry.tracking_key,
      })
      const current = balanceMap.get(key)

      if (current) {
        current.quantity -= Number(entry.quantity)
        if (current.quantity <= 0) {
          balanceMap.delete(key)
        }
      }
    }

    if (entry.to_bin_id && shouldReplayStatus(scope.scopeActor, entry.to_status)) {
      const key = makeInventoryKey({
        item_id: entry.item_id,
        bin_id: entry.to_bin_id,
        status: entry.to_status!,
        tracking_key: entry.tracking_key,
      })
      const current = balanceMap.get(key)

      if (current) {
        current.quantity += Number(entry.quantity)
      } else {
        balanceMap.set(key, {
          item_id: entry.item_id,
          item_name: entry.item_name,
          sku: entry.sku,
          warehouse_id: entry.to_warehouse_id ?? entry.from_warehouse_id ?? '',
          warehouse_name: entry.to_warehouse_name ?? entry.from_warehouse_name ?? 'Unknown warehouse',
          zone_id: entry.to_zone_id ?? entry.from_zone_id ?? '',
          zone_name: entry.to_zone_name ?? entry.from_zone_name ?? 'Unknown zone',
          bin_id: entry.to_bin_id,
          bin_name: entry.to_bin_name ?? 'Unknown bin',
          status: entry.to_status!,
          tracking_key: entry.tracking_key,
          quantity: Number(entry.quantity),
          as_of: asOf,
        })
      }
    }
  }

  return Array.from(balanceMap.values())
    .filter((line) => line.quantity > 0)
    .sort((left, right) => left.warehouse_name.localeCompare(right.warehouse_name)
      || left.zone_name.localeCompare(right.zone_name)
      || left.bin_name.localeCompare(right.bin_name)
      || left.item_name.localeCompare(right.item_name))
}

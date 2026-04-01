import type {
  InventoryBalanceSummary,
  InventoryItemSummary,
  InventoryLedgerEntrySummary,
  InventoryMovementPayload,
  InventoryMovementResult,
  InventoryPointInTimeBalanceResult,
  InventoryScanResult,
  InventorySnapshotDetail,
  InventorySnapshotSummary,
  LocationTreeWarehouse,
} from '@leaseops/shared'
import { defineStore } from 'pinia'
import { shallowRef } from 'vue'

import { getJson, requestJson } from '@/lib/api'
import { useAuthStore } from '@/stores/auth'

export const useInventoryStore = defineStore('inventory', () => {
  const authStore = useAuthStore()

  const locations = shallowRef<LocationTreeWarehouse[]>([])
  const items = shallowRef<InventoryItemSummary[]>([])
  const balances = shallowRef<InventoryBalanceSummary[]>([])
  const snapshots = shallowRef<InventorySnapshotSummary[]>([])
  const recentMovements = shallowRef<InventoryLedgerEntrySummary[]>([])
  const snapshotDetail = shallowRef<InventorySnapshotDetail | null>(null)
  const pointInTimeBalances = shallowRef<InventoryPointInTimeBalanceResult[]>([])
  const selectedSnapshotId = shallowRef('')
  const inventoryError = shallowRef('')
  const moveResult = shallowRef<InventoryMovementResult | null>(null)
  const scanResult = shallowRef<InventoryScanResult | null>(null)
  const isLoading = shallowRef(false)
  const scanState = shallowRef<'idle' | 'resolving'>('idle')
  const traceabilityState = shallowRef<'idle' | 'loading_snapshot' | 'loading_balance'>('idle')

  function resetState() {
    locations.value = []
    items.value = []
    balances.value = []
    snapshots.value = []
    recentMovements.value = []
    snapshotDetail.value = null
    pointInTimeBalances.value = []
    selectedSnapshotId.value = ''
    inventoryError.value = ''
    moveResult.value = null
    scanResult.value = null
    isLoading.value = false
    scanState.value = 'idle'
    traceabilityState.value = 'idle'
  }

  async function loadInventoryData() {
    if (!authStore.accessToken) {
      return
    }

    isLoading.value = true
    inventoryError.value = ''

    try {
      const [locationData, itemData, balanceData, ledgerData, snapshotData] = await Promise.all([
        getJson<LocationTreeWarehouse[]>('/api/v1/locations/tree', { accessToken: authStore.accessToken }),
        getJson<InventoryItemSummary[]>('/api/v1/items', { accessToken: authStore.accessToken }),
        getJson<InventoryBalanceSummary[]>('/api/v1/inventory/balances', { accessToken: authStore.accessToken }),
        getJson<InventoryLedgerEntrySummary[]>('/api/v1/inventory/ledger', { accessToken: authStore.accessToken }),
        getJson<InventorySnapshotSummary[]>('/api/v1/inventory/snapshots', { accessToken: authStore.accessToken }),
      ])

      locations.value = locationData
      items.value = itemData
      balances.value = balanceData
      recentMovements.value = ledgerData
      snapshots.value = snapshotData

      const nextSnapshotId = snapshotData.some((snapshot) => snapshot.id === selectedSnapshotId.value)
        ? selectedSnapshotId.value
        : (snapshotData[0]?.id ?? '')

      if (nextSnapshotId) {
        await loadSnapshotDetail(nextSnapshotId)
      } else {
        selectedSnapshotId.value = ''
        snapshotDetail.value = null
      }
    } catch (error) {
      inventoryError.value = error instanceof Error ? error.message : 'Unable to load inventory data.'
    } finally {
      isLoading.value = false
    }
  }

  async function createMovement(payload: InventoryMovementPayload) {
    if (!authStore.accessToken || !authStore.csrfToken) {
      return
    }

    inventoryError.value = ''
    moveResult.value = null

    try {
      moveResult.value = await requestJson<InventoryMovementResult>('/api/v1/inventory/movements', {
        method: 'POST',
        accessToken: authStore.accessToken,
        csrfToken: authStore.csrfToken,
        signed: true,
        body: payload,
      })

      await loadInventoryData()
    } catch (error) {
      inventoryError.value = error instanceof Error ? error.message : 'Unable to create inventory movement.'
    }
  }

  async function runSnapshot() {
    if (!authStore.accessToken || !authStore.csrfToken) {
      return
    }

    inventoryError.value = ''

    try {
      await requestJson<InventorySnapshotSummary>('/api/v1/inventory/snapshots/run', {
        method: 'POST',
        accessToken: authStore.accessToken,
        csrfToken: authStore.csrfToken,
        signed: true,
        body: {},
      })
      await loadInventoryData()
    } catch (error) {
      inventoryError.value = error instanceof Error ? error.message : 'Unable to create inventory snapshot.'
    }
  }

  async function loadSnapshotDetail(snapshotId: string) {
    if (!authStore.accessToken || !snapshotId) {
      return
    }

    traceabilityState.value = 'loading_snapshot'
    inventoryError.value = ''

    try {
      snapshotDetail.value = await getJson<InventorySnapshotDetail>(`/api/v1/inventory/snapshots/${snapshotId}`, {
        accessToken: authStore.accessToken,
      })
      selectedSnapshotId.value = snapshotId
    } catch (error) {
      inventoryError.value = error instanceof Error ? error.message : 'Unable to load inventory snapshot detail.'
    } finally {
      traceabilityState.value = 'idle'
    }
  }

  async function lookupPointInTime(asOf: string) {
    if (!authStore.accessToken || !asOf) {
      return
    }

    traceabilityState.value = 'loading_balance'
    inventoryError.value = ''

    try {
      pointInTimeBalances.value = await getJson<InventoryPointInTimeBalanceResult[]>(`/api/v1/inventory/point-in-time-balance?as_of=${encodeURIComponent(asOf)}`, {
        accessToken: authStore.accessToken,
      })
    } catch (error) {
      inventoryError.value = error instanceof Error ? error.message : 'Unable to reconstruct point-in-time inventory.'
    } finally {
      traceabilityState.value = 'idle'
    }
  }

  async function resolveScan(scanInput: string) {
    if (!authStore.accessToken) {
      return
    }

    scanState.value = 'resolving'
    inventoryError.value = ''

    try {
      scanResult.value = await requestJson<InventoryScanResult>('/api/v1/inventory/scan', {
        method: 'POST',
        accessToken: authStore.accessToken,
        body: { scan_input: scanInput },
      })
    } catch (error) {
      inventoryError.value = error instanceof Error ? error.message : 'Unable to resolve the inventory scan.'
    } finally {
      scanState.value = 'idle'
    }
  }

  return {
    balances,
    inventoryError,
    isLoading,
    items,
    locations,
    moveResult,
    pointInTimeBalances,
    recentMovements,
    resolveScan,
    scanResult,
    scanState,
    selectedSnapshotId,
    snapshotDetail,
    snapshots,
    traceabilityState,
    createMovement,
    loadInventoryData,
    loadSnapshotDetail,
    lookupPointInTime,
    resetState,
    runSnapshot,
  }
})

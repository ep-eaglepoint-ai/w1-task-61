<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { ref } from 'vue'

import InventoryBalancesPanel from '@/components/inventory/InventoryBalancesPanel.vue'
import InventoryHistoryPanel from '@/components/inventory/InventoryHistoryPanel.vue'
import InventoryMoveForm from '@/components/inventory/InventoryMoveForm.vue'
import InventoryScanPanel from '@/components/inventory/InventoryScanPanel.vue'
import InventorySummaryPanel from '@/components/inventory/InventorySummaryPanel.vue'
import { useInventoryStore } from '@/stores/inventory'

const inventoryStore = useInventoryStore()
const {
  balances,
  inventoryError,
  items,
  locations,
  moveResult,
  pointInTimeBalances,
  recentMovements,
  scanResult,
  scanState,
  selectedSnapshotId,
  snapshotDetail,
  snapshots,
  traceabilityState,
} = storeToRefs(inventoryStore)
const selectedScanItemId = ref('')

function handleMovement(payload: {
  item_id: string
  quantity: number
  from_bin_id: string
  from_status: 'in_stock' | 'issued' | 'in_transit' | 'scrapped'
  to_bin_id: string
  to_status: 'in_stock' | 'issued' | 'in_transit' | 'scrapped'
  reason_code: string
}) {
  void inventoryStore.createMovement(payload)
}

function handleSnapshot() {
  void inventoryStore.runSnapshot()
}

function handleScan(scanInput: string) {
  void inventoryStore.resolveScan(scanInput)
}

function handleApplyScan(itemId: string) {
  selectedScanItemId.value = itemId
}

function handleSnapshotDetail(snapshotId: string) {
  void inventoryStore.loadSnapshotDetail(snapshotId)
}

function handlePointInTimeLookup(asOf: string) {
  void inventoryStore.lookupPointInTime(asOf)
}
</script>

<template>
  <div class="grid gap-5">
    <InventorySummaryPanel :balances="balances" :snapshots="snapshots" @snapshot="handleSnapshot" />

    <section class="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
      <div class="grid gap-5">
        <InventoryScanPanel
          :error-message="inventoryError"
          :is-resolving="scanState === 'resolving'"
          :result="scanResult"
          @apply="handleApplyScan"
          @scan="handleScan"
        />
        <InventoryMoveForm :error-message="inventoryError" :items="items" :locations="locations" :prefill-item-id="selectedScanItemId" @submit="handleMovement" />
      </div>
      <InventoryBalancesPanel :balances="balances" :move-result="moveResult" />
    </section>

    <InventoryHistoryPanel
      :error-message="inventoryError"
      :is-loading-point-in-time="traceabilityState === 'loading_balance'"
      :is-loading-snapshot="traceabilityState === 'loading_snapshot'"
      :point-in-time-balances="pointInTimeBalances"
      :recent-movements="recentMovements"
      :selected-snapshot-id="selectedSnapshotId"
      :snapshot-detail="snapshotDetail"
      :snapshots="snapshots"
      @lookup-point-in-time="handlePointInTimeLookup"
      @select-snapshot="handleSnapshotDetail"
    />
  </div>
</template>

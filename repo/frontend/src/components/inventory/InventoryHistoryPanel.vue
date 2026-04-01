<script setup lang="ts">
import type {
  InventoryLedgerEntrySummary,
  InventoryPointInTimeBalanceResult,
  InventorySnapshotDetail,
  InventorySnapshotSummary,
} from '@leaseops/shared'
import { shallowRef, watch } from 'vue'

import Card from '@/components/ui/Card.vue'
import Button from '@/components/ui/Button.vue'

const props = defineProps<{
  errorMessage: string
  isLoadingPointInTime: boolean
  isLoadingSnapshot: boolean
  pointInTimeBalances: InventoryPointInTimeBalanceResult[]
  recentMovements: InventoryLedgerEntrySummary[]
  selectedSnapshotId: string
  snapshotDetail: InventorySnapshotDetail | null
  snapshots: InventorySnapshotSummary[]
}>()

const emit = defineEmits<{
  lookupPointInTime: [asOf: string]
  selectSnapshot: [snapshotId: string]
}>()

const selectedSnapshot = shallowRef('')
const asOf = shallowRef('')

watch(
  () => props.selectedSnapshotId,
  (value) => {
    selectedSnapshot.value = value
  },
  { immediate: true },
)

function selectSnapshot(snapshotId: string) {
  selectedSnapshot.value = snapshotId
  emit('selectSnapshot', snapshotId)
}

function lookupPointInTime() {
  if (!asOf.value) {
    return
  }

  emit('lookupPointInTime', new Date(asOf.value).toISOString())
}
</script>

<template>
  <Card class="p-6">
    <div class="grid gap-5 xl:grid-cols-[1fr_0.8fr]">
      <div class="space-y-4">
        <div>
          <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Movement history</p>
          <h3 class="mt-2 text-2xl">Recent ledger activity</h3>
        </div>
        <div class="grid gap-3">
          <article
            v-for="movement in recentMovements"
            :key="movement.id"
            class="rounded-[22px] border border-[color:var(--outline)] bg-white/80 p-4"
          >
            <p class="font-semibold">{{ movement.item_name }}</p>
            <p class="text-sm text-[color:var(--foreground-soft)]">
              {{ movement.reason_code }} · {{ movement.from_status ?? 'source-less' }} -> {{ movement.to_status ?? 'none' }} · {{ movement.quantity }} · {{ movement.reference_type ?? 'manual' }}
            </p>
            <p class="mt-2 text-xs uppercase tracking-[0.14em] text-[color:var(--foreground-muted)]">
              {{ new Date(movement.performed_at).toLocaleString() }}
            </p>
          </article>
        </div>
      </div>

      <div class="grid gap-4">
        <div class="rounded-[24px] border border-[color:var(--outline)] bg-white/80 p-4">
          <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Snapshots</p>
          <h3 class="mt-2 text-2xl">Historical freeze points</h3>
          <div class="mt-4 grid gap-3">
            <select
              v-model="selectedSnapshot"
              class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]"
              name="snapshot-detail"
              @change="selectSnapshot(selectedSnapshot)"
            >
              <option disabled value="">Select a snapshot</option>
              <option v-for="snapshot in snapshots" :key="snapshot.id" :value="snapshot.id">
                {{ snapshot.id }} · {{ snapshot.line_count }} visible lines
              </option>
            </select>
            <p v-if="snapshotDetail" class="text-sm text-[color:var(--foreground-soft)]">
              Snapshot {{ snapshotDetail.id }} captures {{ snapshotDetail.line_count }} visible lines as of
              {{ new Date(snapshotDetail.created_at).toLocaleString() }}.
            </p>
            <p v-if="isLoadingSnapshot" class="text-sm text-[color:var(--foreground-soft)]">Loading snapshot detail…</p>
            <div v-if="snapshotDetail" class="grid gap-2">
              <article
                v-for="line in snapshotDetail.lines.slice(0, 6)"
                :key="`${line.item_id}-${line.bin_id}-${line.status}-${line.tracking_key}`"
                class="rounded-[18px] border border-[color:var(--outline)] bg-[color:var(--surface)] px-3 py-2 text-sm"
              >
                <p class="font-semibold">{{ line.item_name }}</p>
                <p class="text-[color:var(--foreground-soft)]">{{ line.warehouse_name }} / {{ line.bin_name }} · {{ line.status }} · {{ line.quantity }}</p>
              </article>
            </div>
          </div>
        </div>

        <div class="rounded-[24px] border border-[color:var(--outline)] bg-white/80 p-4">
          <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Point-in-time</p>
          <h3 class="mt-2 text-2xl">Replay balances for an audit timestamp</h3>
          <div class="mt-4 grid gap-3">
            <input
              v-model="asOf"
              class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]"
              name="inventory-as-of"
              type="datetime-local"
            >
            <Button :disabled="isLoadingPointInTime || !asOf" variant="secondary" @click="lookupPointInTime">
              {{ isLoadingPointInTime ? 'Replaying…' : 'Replay balances' }}
            </Button>
            <p v-if="errorMessage" class="text-sm text-rose-700">{{ errorMessage }}</p>
            <div v-if="pointInTimeBalances.length > 0" class="grid gap-2">
              <article
                v-for="line in pointInTimeBalances.slice(0, 8)"
                :key="`${line.item_id}-${line.bin_id}-${line.status}-${line.tracking_key}-as-of`"
                class="rounded-[18px] border border-[color:var(--outline)] bg-[color:var(--surface)] px-3 py-2 text-sm"
              >
                <p class="font-semibold">{{ line.item_name }}</p>
                <p class="text-[color:var(--foreground-soft)]">{{ line.warehouse_name }} / {{ line.bin_name }} · {{ line.status }} · {{ line.quantity }}</p>
              </article>
            </div>
            <p v-else class="text-sm text-[color:var(--foreground-soft)]">Run a replay to inspect historical balances using snapshot baseline plus ledger replay.</p>
          </div>
        </div>
      </div>
    </div>
  </Card>
</template>

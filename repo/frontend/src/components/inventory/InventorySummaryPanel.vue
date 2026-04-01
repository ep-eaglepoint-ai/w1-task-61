<script setup lang="ts">
import type { InventoryBalanceSummary, InventorySnapshotSummary } from '@leaseops/shared'
import { Boxes, Camera, PackageSearch } from 'lucide-vue-next'
import { computed } from 'vue'

import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'

const props = defineProps<{
  balances: InventoryBalanceSummary[]
  snapshots: InventorySnapshotSummary[]
}>()

const emit = defineEmits<{
  snapshot: []
}>()

const totalQuantity = computed(() => props.balances.reduce((sum, entry) => sum + Number(entry.quantity), 0))
const distinctBins = computed(() => new Set(props.balances.map((entry) => entry.bin_id)).size)
const latestSnapshot = computed(() => props.snapshots[0] ?? null)
</script>

<template>
  <Card tone="strong" class="p-6 md:p-7">
    <div class="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
      <div class="space-y-4">
        <div>
          <p class="text-xs uppercase tracking-[0.18em] text-white/68">Inventory core</p>
          <h3 class="mt-2 text-3xl">Ledger-backed stock movement with non-negative enforcement.</h3>
        </div>
        <p class="max-w-2xl text-sm leading-6 text-white/78">
          Warehouse staff can now review live balances, execute controlled stock transfers, run snapshots, and see order-linked issue activity as fulfillment tickets are closed.
        </p>
        <Button variant="secondary" @click="emit('snapshot')">
          <Camera class="size-4" />
          Run snapshot now
        </Button>
      </div>

      <div class="grid gap-3 md:grid-cols-3 xl:grid-cols-1">
        <article class="rounded-[22px] bg-white/10 p-4">
          <div class="flex items-center gap-3">
            <Boxes class="size-5" />
            <div>
              <p class="text-[11px] uppercase tracking-[0.18em] text-white/60">Total quantity</p>
              <strong class="text-2xl">{{ totalQuantity }}</strong>
            </div>
          </div>
        </article>
        <article class="rounded-[22px] bg-white/10 p-4">
          <div class="flex items-center gap-3">
            <PackageSearch class="size-5" />
            <div>
              <p class="text-[11px] uppercase tracking-[0.18em] text-white/60">Active bins</p>
              <strong class="text-2xl">{{ distinctBins }}</strong>
            </div>
          </div>
        </article>
        <article class="rounded-[22px] bg-white/10 p-4">
          <p class="text-[11px] uppercase tracking-[0.18em] text-white/60">Latest snapshot</p>
          <strong class="mt-1 block text-lg">{{ latestSnapshot ? latestSnapshot.line_count : 0 }} lines</strong>
          <p class="text-sm text-white/64">
            {{ latestSnapshot ? new Date(latestSnapshot.created_at).toLocaleString() : 'No snapshot yet' }}
          </p>
        </article>
      </div>
    </div>
  </Card>
</template>

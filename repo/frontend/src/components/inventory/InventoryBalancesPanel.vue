<script setup lang="ts">
import type { InventoryBalanceSummary, InventoryMovementResult } from '@leaseops/shared'

import Badge from '@/components/ui/Badge.vue'
import Card from '@/components/ui/Card.vue'

defineProps<{
  balances: InventoryBalanceSummary[]
  moveResult: InventoryMovementResult | null
}>()
</script>

<template>
  <Card class="p-6">
    <div class="space-y-4">
      <div class="flex items-center justify-between gap-4">
        <div>
          <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Live balances</p>
          <h3 class="mt-2 text-2xl">Current stock projections</h3>
        </div>
        <Badge v-if="moveResult" variant="accent">Last move {{ moveResult.movement_id.slice(0, 14) }}</Badge>
      </div>

      <div v-if="moveResult" class="rounded-[22px] bg-[color:var(--accent-soft)] px-4 py-3 text-sm text-[color:var(--accent-strong)]">
        Movement committed. Source balance {{ moveResult.source_balance }}, destination balance {{ moveResult.destination_balance }}.
      </div>

      <div class="grid gap-3 md:grid-cols-2">
        <article
          v-for="balance in balances"
          :key="balance.key"
          class="rounded-[22px] border border-[color:var(--outline)] bg-white/80 p-4"
        >
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="font-semibold">{{ balance.item_name }}</p>
              <p class="text-sm text-[color:var(--foreground-soft)]">{{ balance.warehouse_name }} · {{ balance.zone_name }} · {{ balance.bin_name }}</p>
            </div>
            <Badge variant="subtle">{{ balance.status }}</Badge>
          </div>
          <div class="mt-4 flex items-end justify-between gap-3">
            <p class="text-sm uppercase tracking-[0.14em] text-[color:var(--foreground-muted)]">{{ balance.sku }}</p>
            <strong class="text-3xl">{{ balance.quantity }}</strong>
          </div>
        </article>
      </div>
    </div>
  </Card>
</template>

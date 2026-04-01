<script setup lang="ts">
import type { InventoryBalanceSummary } from '@leaseops/shared'
import { computed } from 'vue'
import { CalendarClock, CircleDollarSign, PackageCheck } from 'lucide-vue-next'

import Badge from '@/components/ui/Badge.vue'
import Card from '@/components/ui/Card.vue'

const props = defineProps<{
  balances: InventoryBalanceSummary[]
  metrics: {
    openCount: number
    fulfillmentReadyCount: number
    refundableCount: number
  }
}>()

const trackedSkuCount = computed(() => new Set(props.balances.map((balance) => balance.item_id)).size)
</script>

<template>
  <Card class="overflow-hidden p-0">
    <div class="grid gap-0 xl:grid-cols-[1.25fr_0.75fr]">
      <div class="border-b border-[color:var(--outline)] bg-[linear-gradient(135deg,rgba(255,255,255,0.94),rgba(216,240,235,0.66))] p-6 md:p-7 xl:border-b-0 xl:border-r">
        <div class="max-w-3xl space-y-4">
          <div class="flex flex-wrap items-center gap-3">
            <Badge variant="accent">Orders and fulfillment</Badge>
            <p class="text-xs uppercase tracking-[0.2em] text-[color:var(--foreground-muted)]">Orders and fulfillment</p>
          </div>

          <div>
            <h2 class="text-3xl md:text-4xl">Run customer orders through a policy-guided service bench.</h2>
            <p class="mt-3 max-w-2xl text-sm leading-6 text-[color:var(--foreground-soft)] md:text-base">
              Keep customer intake, pricing snapshots, reschedule and cancellation windows, and fulfillment readiness visible in one place.
            </p>
          </div>

          <div class="grid gap-3 md:grid-cols-3">
            <article class="rounded-[24px] border border-[color:var(--outline)] bg-white/85 p-4 shadow-[0_18px_50px_rgba(22,43,67,0.08)]">
              <div class="flex items-center gap-3">
                <CalendarClock class="size-5 text-[color:var(--primary)]" />
                <div>
                  <p class="text-sm font-semibold">24-hour guardrail</p>
                  <p class="text-sm text-[color:var(--foreground-soft)]">Reschedules lock inside the final 24 hours.</p>
                </div>
              </div>
            </article>

            <article class="rounded-[24px] border border-[color:var(--outline)] bg-white/85 p-4 shadow-[0_18px_50px_rgba(22,43,67,0.08)]">
              <div class="flex items-center gap-3">
                <CircleDollarSign class="size-5 text-[color:var(--accent-strong)]" />
                <div>
                  <p class="text-sm font-semibold">15-minute free cancel</p>
                  <p class="text-sm text-[color:var(--foreground-soft)]">Then 10% fee capped at $50.00.</p>
                </div>
              </div>
            </article>

            <article class="rounded-[24px] border border-[color:var(--outline)] bg-white/85 p-4 shadow-[0_18px_50px_rgba(22,43,67,0.08)]">
              <div class="flex items-center gap-3">
                <PackageCheck class="size-5 text-[color:var(--primary)]" />
                <div>
                  <p class="text-sm font-semibold">Inventory-linked tickets</p>
                  <p class="text-sm text-[color:var(--foreground-soft)]">Ticketing allocates live in-stock inventory.</p>
                </div>
              </div>
            </article>
          </div>
        </div>
      </div>

      <div class="grid gap-3 bg-[rgba(18,43,67,0.95)] p-6 text-white md:grid-cols-3 xl:grid-cols-1 xl:p-7">
        <article class="rounded-[24px] border border-white/12 bg-white/8 p-4">
          <p class="text-xs uppercase tracking-[0.18em] text-white/60">Open orders</p>
          <p class="mt-3 text-3xl font-semibold">{{ metrics.openCount }}</p>
          <p class="mt-2 text-sm text-white/70">Awaiting payment, paid, or already ticketed.</p>
        </article>

        <article class="rounded-[24px] border border-white/12 bg-white/8 p-4">
          <p class="text-xs uppercase tracking-[0.18em] text-white/60">Ready tickets</p>
          <p class="mt-3 text-3xl font-semibold">{{ metrics.fulfillmentReadyCount }}</p>
          <p class="mt-2 text-sm text-white/70">Orders staged for warehouse issue.</p>
        </article>

        <article class="rounded-[24px] border border-white/12 bg-white/8 p-4">
          <p class="text-xs uppercase tracking-[0.18em] text-white/60">Rentable SKUs</p>
          <p class="mt-3 text-3xl font-semibold">{{ trackedSkuCount }}</p>
          <p class="mt-2 text-sm text-white/70">Current inventory catalog visible to customer service.</p>
        </article>
      </div>
    </div>
  </Card>
</template>

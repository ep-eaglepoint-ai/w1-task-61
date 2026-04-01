<script setup lang="ts">
import { BadgeDollarSign, Clock3, FileWarning } from 'lucide-vue-next'

import Badge from '@/components/ui/Badge.vue'
import Card from '@/components/ui/Card.vue'

defineProps<{
  metrics: {
    activeSchedules: number
    generatedBills: number
    overdueBills: number
    postedPayments: number
    unmatchedExternal: number
  }
}>()
</script>

<template>
  <Card class="overflow-hidden p-0">
    <div class="grid gap-0 xl:grid-cols-[1.2fr_0.8fr]">
      <div class="border-b border-[color:var(--outline)] bg-[linear-gradient(135deg,rgba(255,251,244,0.92),rgba(244,231,214,0.78))] p-6 md:p-7 xl:border-b-0 xl:border-r">
        <div class="space-y-4">
          <div class="flex flex-wrap items-center gap-3">
            <Badge variant="accent">Billing and reconciliation</Badge>
            <p class="text-xs uppercase tracking-[0.2em] text-[color:var(--foreground-muted)]">Billing, payments, and reconciliation</p>
          </div>

          <div>
            <h2 class="text-3xl md:text-4xl">Manage bill generation, payment postings, invoices, and receipts in one operator workspace.</h2>
            <p class="mt-3 max-w-3xl text-sm leading-6 text-[color:var(--foreground-soft)] md:text-base">
              Track recurring and supplemental bills, post offline or WeChat-linked payments, reconcile statement imports, and review invoice and receipt records tied to each bill and payment reference.
            </p>
          </div>
        </div>
      </div>

      <div class="grid gap-3 bg-[rgba(66,45,31,0.96)] p-6 text-white md:grid-cols-5 xl:grid-cols-1 xl:p-7">
        <article class="rounded-[24px] border border-white/10 bg-white/8 p-4">
          <div class="flex items-center gap-3">
            <Clock3 class="size-5 text-[#f9d29d]" />
            <div>
              <p class="text-xs uppercase tracking-[0.18em] text-white/60">Active schedules</p>
              <p class="mt-2 text-3xl font-semibold">{{ metrics.activeSchedules }}</p>
            </div>
          </div>
        </article>

        <article class="rounded-[24px] border border-white/10 bg-white/8 p-4">
          <div class="flex items-center gap-3">
            <BadgeDollarSign class="size-5 text-[#f9d29d]" />
            <div>
              <p class="text-xs uppercase tracking-[0.18em] text-white/60">Generated bills</p>
              <p class="mt-2 text-3xl font-semibold">{{ metrics.generatedBills }}</p>
            </div>
          </div>
        </article>

        <article class="rounded-[24px] border border-white/10 bg-white/8 p-4">
          <div class="flex items-center gap-3">
            <FileWarning class="size-5 text-[#f9d29d]" />
            <div>
              <p class="text-xs uppercase tracking-[0.18em] text-white/60">Overdue or penalized</p>
              <p class="mt-2 text-3xl font-semibold">{{ metrics.overdueBills }}</p>
            </div>
          </div>
        </article>

        <article class="rounded-[24px] border border-white/10 bg-white/8 p-4">
          <div class="flex items-center gap-3">
            <BadgeDollarSign class="size-5 text-[#f9d29d]" />
            <div>
              <p class="text-xs uppercase tracking-[0.18em] text-white/60">Posted payments</p>
              <p class="mt-2 text-3xl font-semibold">{{ metrics.postedPayments }}</p>
            </div>
          </div>
        </article>

        <article class="rounded-[24px] border border-white/10 bg-white/8 p-4">
          <div class="flex items-center gap-3">
            <FileWarning class="size-5 text-[#f9d29d]" />
            <div>
              <p class="text-xs uppercase tracking-[0.18em] text-white/60">Latest unmatched external</p>
              <p class="mt-2 text-3xl font-semibold">{{ metrics.unmatchedExternal }}</p>
            </div>
          </div>
        </article>
      </div>
    </div>
  </Card>
</template>

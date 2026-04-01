<script setup lang="ts">
import type { BillingRunSummary } from '@leaseops/shared'

import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'

const props = defineProps<{
  canRunGeneration: boolean
  isSubmitting: boolean
  runs: BillingRunSummary[]
}>()

const emit = defineEmits<{
  refresh: []
  runMonthly: []
  runPenalty: []
}>()
</script>

<template>
  <Card class="p-6 md:p-7">
    <div class="space-y-5">
      <div class="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Run controls</p>
          <h3 class="mt-2 text-2xl">Generation and penalty runs</h3>
          <p class="mt-2 text-sm leading-6 text-[color:var(--foreground-soft)]">
            Trigger the real backend run logic from the UI. Monthly runs create bill records from active schedules; penalty runs evaluate overdue balances and create penalty bills only when one is not already open.
          </p>
        </div>

        <div class="flex flex-wrap gap-2">
          <Button :disabled="isSubmitting" variant="ghost" @click="emit('refresh')">Refresh data</Button>
          <template v-if="canRunGeneration">
            <Button :disabled="isSubmitting" variant="secondary" @click="emit('runMonthly')">Run monthly generation</Button>
            <Button :disabled="isSubmitting" @click="emit('runPenalty')">Run penalty evaluation</Button>
          </template>
        </div>
      </div>
      <p v-if="!canRunGeneration" class="rounded-[22px] border border-dashed border-[color:var(--outline)] bg-[rgba(243,235,222,0.24)] px-4 py-4 text-sm text-[color:var(--foreground-soft)]">
        Your account can review billing run history but cannot trigger monthly or penalty runs.
      </p>

      <div v-if="props.runs.length === 0" class="rounded-[24px] border border-dashed border-[color:var(--outline)] bg-white/70 px-4 py-5 text-sm text-[color:var(--foreground-soft)]">
        No billing runs have been recorded yet.
      </div>

      <div v-else class="max-h-[340px] space-y-3 overflow-y-auto pr-1">
        <article v-for="run in props.runs" :key="run.id" class="rounded-[22px] border border-[color:var(--outline)] bg-white/82 px-4 py-3">
          <div class="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
            <div>
              <p class="text-xs uppercase tracking-[0.16em] text-[color:var(--foreground-muted)]">{{ run.run_type }} run</p>
              <p class="mt-1 font-semibold text-[color:var(--foreground)]">{{ run.generated_bill_count }} bill(s) generated</p>
              <p class="mt-1 text-sm text-[color:var(--foreground-soft)]">{{ run.affected_schedule_count }} schedule or bill candidate(s) evaluated</p>
            </div>
            <p class="text-sm text-[color:var(--foreground-muted)]">{{ new Date(run.created_at).toLocaleString() }}</p>
          </div>
        </article>
      </div>
    </div>
  </Card>
</template>

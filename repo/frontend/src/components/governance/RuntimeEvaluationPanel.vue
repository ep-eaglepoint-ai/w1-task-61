<script setup lang="ts">
import type { ExperimentAssignmentSummary, FeatureFlagEvaluationSummary } from '@leaseops/shared'

import Badge from '@/components/ui/Badge.vue'
import Card from '@/components/ui/Card.vue'

defineProps<{
  experimentAssignments: ExperimentAssignmentSummary[]
  flagEvaluations: FeatureFlagEvaluationSummary[]
}>()
</script>

<template>
  <Card class="grid gap-5 p-6">
    <div>
      <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Runtime evaluation</p>
      <h3 class="mt-2 text-2xl">Current-user rollout decisions</h3>
      <p class="mt-2 text-sm text-[color:var(--foreground-soft)]">
        These rows come from the backend evaluation engine, including role checks, rollout bucketing, and persisted experiment assignment.
      </p>
    </div>

    <div class="grid gap-4 xl:grid-cols-2">
      <section class="grid gap-3">
        <div class="flex items-center justify-between gap-3">
          <p class="text-sm font-semibold">Feature flags</p>
          <Badge variant="accent">{{ flagEvaluations.length }} evaluated</Badge>
        </div>
        <article
          v-for="flag in flagEvaluations"
          :key="flag.flag_id"
          class="rounded-[22px] border border-[color:var(--outline)] bg-white/82 p-4"
        >
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="font-semibold">{{ flag.label }}</p>
              <p class="text-sm text-[color:var(--foreground-soft)]">{{ flag.flag_key }} · {{ flag.reason.replaceAll('_', ' ') }}</p>
            </div>
            <Badge :variant="flag.enabled ? 'accent' : 'default'">{{ flag.enabled ? 'enabled' : 'disabled' }}</Badge>
          </div>
          <p class="mt-3 text-xs uppercase tracking-[0.14em] text-[color:var(--foreground-muted)]">
            Bucket {{ flag.bucket_percent.toFixed(2) }} · rollout {{ flag.rollout_percent }}%
          </p>
        </article>
      </section>

      <section class="grid gap-3">
        <div class="flex items-center justify-between gap-3">
          <p class="text-sm font-semibold">Experiment assignments</p>
          <Badge variant="accent">{{ experimentAssignments.length }} tracked</Badge>
        </div>
        <article
          v-for="experiment in experimentAssignments"
          :key="experiment.experiment_id"
          class="rounded-[22px] border border-[color:var(--outline)] bg-white/82 p-4"
        >
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="font-semibold">{{ experiment.label }}</p>
              <p class="text-sm text-[color:var(--foreground-soft)]">{{ experiment.experiment_key }}</p>
            </div>
            <Badge :variant="experiment.assigned_variant ? 'accent' : 'default'">
              {{ experiment.assigned_variant ? experiment.assigned_variant.label : 'inactive' }}
            </Badge>
          </div>
          <p class="mt-3 text-xs uppercase tracking-[0.14em] text-[color:var(--foreground-muted)]">
            {{ experiment.linked_flag_enabled ? 'Linked flag enabled' : 'Linked flag disabled' }}
            <span v-if="experiment.bucket_percent != null">· bucket {{ experiment.bucket_percent.toFixed(2) }}</span>
          </p>
        </article>
      </section>
    </div>
  </Card>
</template>

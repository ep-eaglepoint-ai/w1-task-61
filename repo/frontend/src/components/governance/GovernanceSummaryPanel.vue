<script setup lang="ts">
import Badge from '@/components/ui/Badge.vue'
import Card from '@/components/ui/Card.vue'

defineProps<{
  metrics: {
    auditCount: number
    privacyReads: number
    activeFlags: number
    experiments: number
    latestP95: number
    cleansingRuns: number
    recentJobRuns: number
  }
}>()
</script>

<template>
  <Card class="overflow-hidden p-0">
    <div class="grid gap-0 xl:grid-cols-[1.2fr_0.8fr]">
      <div class="border-b border-[color:var(--outline)] bg-[linear-gradient(135deg,rgba(247,245,255,0.94),rgba(231,226,249,0.76))] p-6 md:p-7 xl:border-b-0 xl:border-r">
        <div class="space-y-4">
          <div class="flex flex-wrap items-center gap-3">
            <Badge variant="accent">Governance controls</Badge>
            <p class="text-xs uppercase tracking-[0.2em] text-[color:var(--foreground-muted)]">Audit, flags, monitoring, and cleansing</p>
          </div>
          <div>
            <h2 class="text-3xl md:text-4xl">Review audit history, rollout controls, runtime metrics, and cleansing quality.</h2>
            <p class="mt-3 max-w-3xl text-sm leading-6 text-[color:var(--foreground-soft)] md:text-base">
              Use governance records to evaluate access events, flag and experiment behavior, runtime performance, scheduled jobs, and environment-data cleansing outcomes.
            </p>
          </div>
        </div>
      </div>
      <div class="grid gap-3 bg-[rgba(61,38,77,0.96)] p-6 text-white md:grid-cols-3 xl:grid-cols-1 xl:p-7">
        <article class="rounded-[22px] border border-white/10 bg-white/8 p-4"><p class="text-xs uppercase tracking-[0.18em] text-white/60">Audit entries</p><p class="mt-2 text-3xl font-semibold">{{ metrics.auditCount }}</p></article>
        <article class="rounded-[22px] border border-white/10 bg-white/8 p-4"><p class="text-xs uppercase tracking-[0.18em] text-white/60">Privacy reads</p><p class="mt-2 text-3xl font-semibold">{{ metrics.privacyReads }}</p></article>
        <article class="rounded-[22px] border border-white/10 bg-white/8 p-4"><p class="text-xs uppercase tracking-[0.18em] text-white/60">Active flags</p><p class="mt-2 text-3xl font-semibold">{{ metrics.activeFlags }}</p></article>
        <article class="rounded-[22px] border border-white/10 bg-white/8 p-4"><p class="text-xs uppercase tracking-[0.18em] text-white/60">Experiments</p><p class="mt-2 text-3xl font-semibold">{{ metrics.experiments }}</p></article>
        <article class="rounded-[22px] border border-white/10 bg-white/8 p-4"><p class="text-xs uppercase tracking-[0.18em] text-white/60">Recent job runs</p><p class="mt-2 text-3xl font-semibold">{{ metrics.recentJobRuns }}</p></article>
        <article class="rounded-[22px] border border-white/10 bg-white/8 p-4"><p class="text-xs uppercase tracking-[0.18em] text-white/60">Latest p95</p><p class="mt-2 text-3xl font-semibold">{{ metrics.latestP95 }}ms</p></article>
        <article class="rounded-[22px] border border-white/10 bg-white/8 p-4"><p class="text-xs uppercase tracking-[0.18em] text-white/60">Cleansing runs</p><p class="mt-2 text-3xl font-semibold">{{ metrics.cleansingRuns }}</p></article>
      </div>
    </div>
  </Card>
</template>

<script setup lang="ts">
import type { ProfileCompletenessSummary } from '@leaseops/shared'

import Card from '@/components/ui/Card.vue'

defineProps<{
  profileCompleteness: ProfileCompletenessSummary | null
}>()
</script>

<template>
  <Card class="p-6 md:p-7">
    <div class="space-y-4">
      <div>
        <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Profile completeness</p>
        <h3 class="mt-2 text-2xl">Prompt the missing operator profile fields</h3>
      </div>

      <div v-if="!profileCompleteness" class="rounded-[20px] border border-dashed border-[color:var(--outline)] bg-white/78 px-4 py-4 text-sm text-[color:var(--foreground-soft)]">
        Profile completeness is not available yet.
      </div>

      <div v-else>
        <div class="rounded-[22px] border border-[color:var(--outline)] bg-[rgba(227,235,252,0.36)] px-4 py-4">
          <p class="text-sm text-[color:var(--foreground-soft)]">Current score</p>
          <p class="mt-2 text-4xl font-semibold text-[color:var(--foreground)]">{{ profileCompleteness.score_percent }}%</p>
          <p class="mt-2 text-sm text-[color:var(--foreground-soft)]">
            {{ profileCompleteness.threshold_met ? 'Threshold met' : `Prompts remain active until ${profileCompleteness.threshold_percent}% is reached` }}
          </p>
        </div>

        <div class="mt-4 space-y-2">
          <article v-for="prompt in profileCompleteness.prompts" :key="prompt.rule_key" class="rounded-[18px] border border-[color:var(--outline)] bg-white/82 px-3 py-2 text-sm text-[color:var(--foreground-soft)]">
            <p class="font-semibold text-[color:var(--foreground)]">{{ prompt.label }}</p>
            <p class="mt-1">{{ prompt.message }}</p>
          </article>
        </div>
      </div>
    </div>
  </Card>
</template>

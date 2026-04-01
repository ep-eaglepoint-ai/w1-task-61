<script setup lang="ts">
import type { ExperimentCreatePayload, ExperimentSummary, FeatureFlagSummary } from '@leaseops/shared'
import { reactive } from 'vue'

import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'

const props = defineProps<{
  canManageExperiments: boolean
  experiments: ExperimentSummary[]
  featureFlags: FeatureFlagSummary[]
  errorMessage: string
  isSubmitting: boolean
}>()

const emit = defineEmits<{
  createExperiment: [payload: ExperimentCreatePayload]
}>()

const form = reactive<ExperimentCreatePayload>({
  experiment_key: '',
  label: '',
  flag_id: '',
  variants: [
    { key: 'control', label: 'Control', allocation_percent: 50 },
    { key: 'treatment', label: 'Treatment', allocation_percent: 50 },
  ],
})

function addVariant() {
  form.variants.push({ key: `variant_${form.variants.length + 1}`, label: `Variant ${form.variants.length + 1}`, allocation_percent: 0 })
}

function removeVariant(index: number) {
  if (form.variants.length <= 2) return
  form.variants.splice(index, 1)
}

function submit() {
  emit('createExperiment', {
    experiment_key: form.experiment_key,
    label: form.label,
    flag_id: form.flag_id || undefined,
    variants: form.variants.map((variant) => ({
      key: variant.key,
      label: variant.label,
      allocation_percent: Number(variant.allocation_percent),
    })),
  })
}

function resolveFlagLabel(flagId: string | null) {
  if (!flagId) return 'Standalone experiment'
  return props.featureFlags.find((flag) => flag.id === flagId)?.label ?? flagId
}
</script>

<template>
  <Card class="p-6 md:p-7">
    <div class="grid gap-5 xl:grid-cols-[0.95fr_1.05fr]">
      <div class="space-y-4">
        <div>
          <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Experiments</p>
          <h3 class="mt-2 text-2xl">Define real governance experiments</h3>
          <p class="mt-2 text-sm text-[color:var(--foreground-soft)]">Variants are persisted on the backend and can optionally link to an existing feature flag.</p>
        </div>
        <form v-if="canManageExperiments" class="grid gap-3" @submit.prevent="submit">
          <input v-model="form.experiment_key" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="experiment-key" placeholder="ops-banner-layout" type="text" />
          <input v-model="form.label" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="experiment-label" placeholder="Operations Banner Layout" type="text" />
          <select v-model="form.flag_id" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="experiment-flag">
            <option value="">No linked flag</option>
            <option v-for="flag in featureFlags" :key="flag.id" :value="flag.id">{{ flag.label }}</option>
          </select>
          <div class="grid gap-3 rounded-[24px] border border-[color:var(--outline)] bg-[rgba(61,38,77,0.03)] p-4">
            <div class="flex items-center justify-between gap-3">
              <div>
                <p class="text-sm font-semibold text-[color:var(--foreground)]">Variants</p>
                <p class="mt-1 text-sm text-[color:var(--foreground-soft)]">Use real variant definitions with explicit allocation percentages.</p>
              </div>
              <Button :disabled="isSubmitting" size="sm" variant="secondary" @click="addVariant">Add variant</Button>
            </div>
            <div v-for="(variant, index) in form.variants" :key="`${variant.key}-${index}`" class="grid gap-3 rounded-[20px] border border-[color:var(--outline)] bg-white/82 p-3 md:grid-cols-[0.8fr_1fr_0.7fr_auto] md:items-center">
              <input v-model="variant.key" class="h-10 rounded-2xl border border-[color:var(--outline)] bg-white px-3 outline-none transition focus:border-[color:var(--primary)]" :name="`variant-key-${index}`" placeholder="control" type="text" />
              <input v-model="variant.label" class="h-10 rounded-2xl border border-[color:var(--outline)] bg-white px-3 outline-none transition focus:border-[color:var(--primary)]" :name="`variant-label-${index}`" placeholder="Control" type="text" />
              <input v-model="variant.allocation_percent" class="h-10 rounded-2xl border border-[color:var(--outline)] bg-white px-3 outline-none transition focus:border-[color:var(--primary)]" :name="`variant-percent-${index}`" max="100" min="0" type="number" />
              <Button :disabled="form.variants.length <= 2" size="sm" variant="ghost" @click="removeVariant(index)">Remove</Button>
            </div>
          </div>
          <Button :disabled="isSubmitting" type="submit">Create experiment</Button>
        </form>
        <p v-else class="rounded-[22px] border border-dashed border-[color:var(--outline)] bg-[rgba(243,235,222,0.24)] px-4 py-4 text-sm text-[color:var(--foreground-soft)]">
          Your account can review experiments but cannot create new experiment definitions.
        </p>
        <p v-if="errorMessage" class="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#8a3a2a]">{{ errorMessage }}</p>
      </div>

      <div class="max-h-[420px] space-y-2 overflow-y-auto pr-1">
        <article v-for="experiment in experiments" :key="experiment.id" class="rounded-[22px] border border-[color:var(--outline)] bg-white/82 px-4 py-3 text-sm text-[color:var(--foreground-soft)]">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p class="font-semibold text-[color:var(--foreground)]">{{ experiment.label }}</p>
              <p class="mt-1">{{ experiment.experiment_key }}</p>
            </div>
            <span class="rounded-full bg-[rgba(61,38,77,0.1)] px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--foreground)]">{{ experiment.status }}</span>
          </div>
          <p class="mt-2 text-xs uppercase tracking-[0.16em] text-[color:var(--foreground-muted)]">{{ resolveFlagLabel(experiment.flag_id) }}</p>
          <div class="mt-3 flex flex-wrap gap-2">
            <span v-for="variant in experiment.variants" :key="variant.id" class="rounded-full bg-[rgba(21,45,72,0.08)] px-3 py-1 text-xs font-semibold text-[color:var(--foreground)]">
              {{ variant.label }} · {{ variant.allocation_percent }}%
            </span>
          </div>
        </article>
      </div>
    </div>
  </Card>
</template>

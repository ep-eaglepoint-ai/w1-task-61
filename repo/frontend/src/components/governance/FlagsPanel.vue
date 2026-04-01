<script setup lang="ts">
import type { AppRole, FeatureFlagSummary } from '@leaseops/shared'
import { reactive } from 'vue'

import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'

const props = defineProps<{
  canManageFlags: boolean
  errorMessage: string
  featureFlags: FeatureFlagSummary[]
  isSubmitting: boolean
}>()

const emit = defineEmits<{
  createFlag: [payload: { flag_key: string; label: string; description: string; rollout_percent: number; allowed_roles: AppRole[] }]
  transitionFlag: [flagId: string, action: 'activate' | 'pause' | 'rollback' | 'archive']
}>()

const form = reactive({ flag_key: '', label: '', description: '', rollout_percent: 100, role: 'operations_manager' as AppRole })

function submit() {
  emit('createFlag', {
    flag_key: form.flag_key,
    label: form.label,
    description: form.description,
    rollout_percent: Number(form.rollout_percent),
    allowed_roles: [form.role],
  })
}
</script>

<template>
  <Card class="p-6 md:p-7">
    <div class="space-y-4">
      <div>
        <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Feature flags</p>
        <h3 class="mt-2 text-2xl">Control rollout state from the backend</h3>
      </div>
      <form v-if="canManageFlags" class="grid gap-3" @submit.prevent="submit">
        <input v-model="form.flag_key" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="flag-key" placeholder="ops-workspace-v2" type="text" />
        <input v-model="form.label" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="flag-label" placeholder="Operations Workspace V2" type="text" />
        <textarea v-model="form.description" class="min-h-20 rounded-[22px] border border-[color:var(--outline)] bg-white px-4 py-3 outline-none transition focus:border-[color:var(--primary)]" name="flag-description" placeholder="Controls the new operations workspace path" />
        <div class="grid gap-3 md:grid-cols-2">
          <input v-model="form.rollout_percent" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" max="100" min="0" name="flag-rollout" type="number" />
          <select v-model="form.role" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="flag-role">
            <option value="administrator">Administrator</option>
            <option value="operations_manager">Operations Manager</option>
            <option value="billing_specialist">Billing Specialist</option>
          </select>
        </div>
        <Button :disabled="isSubmitting" type="submit">Create feature flag</Button>
      </form>
      <p v-else class="rounded-[22px] border border-dashed border-[color:var(--outline)] bg-[rgba(243,235,222,0.24)] px-4 py-4 text-sm text-[color:var(--foreground-soft)]">
        Your account can review rollout state but cannot create or transition feature flags.
      </p>
      <div class="max-h-[320px] space-y-2 overflow-y-auto pr-1">
        <article v-for="flag in featureFlags" :key="flag.id" class="rounded-[18px] border border-[color:var(--outline)] bg-white/82 px-3 py-3 text-sm text-[color:var(--foreground-soft)]">
          <div class="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
            <div>
              <p class="font-semibold text-[color:var(--foreground)]">{{ flag.label }}</p>
              <p class="mt-1">{{ flag.description }}</p>
            </div>
            <span class="rounded-full bg-[rgba(61,38,77,0.1)] px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--foreground)]">{{ flag.status }}</span>
          </div>
          <div v-if="canManageFlags" class="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" @click="emit('transitionFlag', flag.id, 'activate')">Activate</Button>
            <Button size="sm" variant="secondary" @click="emit('transitionFlag', flag.id, 'pause')">Pause</Button>
            <Button size="sm" variant="secondary" @click="emit('transitionFlag', flag.id, 'rollback')">Rollback</Button>
          </div>
        </article>
      </div>
      <p v-if="errorMessage" class="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#8a3a2a]">{{ errorMessage }}</p>
    </div>
  </Card>
</template>

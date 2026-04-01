<script setup lang="ts">
import type { AppRole } from '@leaseops/shared'
import { computed, reactive } from 'vue'

import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'

const emit = defineEmits<{
  submit: [payload: {
    username: string
    display_name: string
    email: string
    password: string
    require_mfa: boolean
    roles: AppRole[]
  }]
}>()

const form = reactive({
  username: '',
  display_name: '',
  email: '',
  password: '',
  require_mfa: false,
  role: 'warehouse_clerk' as AppRole,
})

const passwordPolicyError = computed(() => {
  if (!form.password) {
    return 'Temporary password is required.'
  }

  if (form.password.length < 12) {
    return 'Temporary password must be at least 12 characters.'
  }

  if (!/[A-Z]/.test(form.password) || !/[a-z]/.test(form.password) || !/[0-9]/.test(form.password)) {
    return 'Temporary password must include upper, lower, and numeric characters.'
  }

  return ''
})

const canSubmit = computed(() => Boolean(form.username && form.display_name && form.email) && !passwordPolicyError.value)

function handleSubmit() {
  if (!canSubmit.value) {
    return
  }

  emit('submit', {
    username: form.username,
    display_name: form.display_name,
    email: form.email,
    password: form.password,
    require_mfa: form.require_mfa,
    roles: [form.role],
  })
}
</script>

<template>
  <Card class="p-6">
    <div class="space-y-4">
      <div>
        <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Admin actions</p>
        <h3 class="mt-2 text-2xl">Create user</h3>
      </div>

      <form class="grid gap-3" @submit.prevent="handleSubmit">
        <input v-model="form.username" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4" name="new-username" placeholder="username" required type="text" />
        <input v-model="form.display_name" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4" name="new-display-name" placeholder="display name" required type="text" />
        <input v-model="form.email" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4" name="new-email" placeholder="email" required type="email" />
        <input v-model="form.password" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4" name="new-password" placeholder="temporary password" required type="password" />
        <p class="text-sm text-[color:var(--foreground-soft)]">Use at least 12 characters with upper, lower, and numeric characters.</p>
        <p v-if="passwordPolicyError" class="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#8a3a2a]">{{ passwordPolicyError }}</p>
        <select v-model="form.role" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4" name="new-role">
          <option value="warehouse_clerk">Warehouse Clerk</option>
          <option value="customer_service_agent">Customer Service Agent</option>
          <option value="billing_specialist">Billing Specialist</option>
          <option value="operations_manager">Operations Manager</option>
          <option value="auditor">Auditor</option>
        </select>
        <label class="flex items-center gap-2 text-sm text-[color:var(--foreground-soft)]">
          <input v-model="form.require_mfa" name="new-require-mfa" type="checkbox" />
          Require MFA on first sign-in
        </label>
        <Button :disabled="!canSubmit" class="w-full" type="submit">Create managed user</Button>
      </form>
    </div>
  </Card>
</template>

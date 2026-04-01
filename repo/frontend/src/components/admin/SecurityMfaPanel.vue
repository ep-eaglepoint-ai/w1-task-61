<script setup lang="ts">
import type { AuthenticatedUser } from '@leaseops/shared'
import { computed, shallowRef } from 'vue'

import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'

const props = defineProps<{
  currentUser: AuthenticatedUser | null
  errorMessage: string
  isSetupOpen: boolean
  recoveryCodes: string[]
  secretBase32: string
}>()

const emit = defineEmits<{
  startEnrollment: []
  resetEnrollment: []
  completeEnrollment: [code: string]
}>()

const code = shallowRef('')

const statusLabel = computed(() => {
  if (!props.currentUser) {
    return 'Unavailable'
  }

  if (props.currentUser.mfa_enrolled) {
    return props.currentUser.require_mfa ? 'Required and enrolled' : 'Enrolled'
  }

  return props.currentUser.require_mfa ? 'Required before next login' : 'Not enrolled'
})

function submit() {
  emit('completeEnrollment', code.value)
}
</script>

<template>
  <Card class="p-6 md:p-7">
    <div class="space-y-5">
      <div class="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Security profile</p>
          <h3 class="mt-2 text-2xl">MFA enrollment and reset</h3>
          <p class="mt-2 text-sm leading-6 text-[color:var(--foreground-soft)]">LeaseOps uses local sessions plus TOTP. Enrollment is operator-driven, and any unmasked recovery or rotation flow stays inside the authenticated workspace.</p>
        </div>
        <Badge variant="accent">{{ statusLabel }}</Badge>
      </div>

      <div class="flex flex-wrap gap-2">
        <Button v-if="!isSetupOpen && !(currentUser?.mfa_enrolled ?? false)" size="sm" variant="secondary" @click="emit('startEnrollment')">Enroll MFA</Button>
        <Button v-if="!isSetupOpen && (currentUser?.mfa_enrolled ?? false)" size="sm" variant="secondary" @click="emit('resetEnrollment')">Rotate MFA</Button>
      </div>

      <div v-if="isSetupOpen" class="space-y-4 rounded-[24px] border border-[color:var(--outline)] bg-[rgba(227,235,252,0.32)] p-4 text-sm text-[color:var(--foreground-soft)]">
        <div>
          <p class="font-semibold text-[color:var(--foreground)]">Authenticator secret</p>
          <p class="mt-1 break-all font-mono text-xs">{{ secretBase32 }}</p>
        </div>
        <div v-if="recoveryCodes.length">
          <p class="font-semibold text-[color:var(--foreground)]">Recovery codes</p>
          <div class="mt-2 flex flex-wrap gap-2">
            <span v-for="recoveryCode in recoveryCodes" :key="recoveryCode" class="rounded-full bg-white px-3 py-1 font-mono text-xs text-[color:var(--foreground)]">{{ recoveryCode }}</span>
          </div>
        </div>
        <form class="grid gap-3" @submit.prevent="submit">
          <input v-model="code" autocomplete="one-time-code" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" inputmode="numeric" maxlength="6" name="mfa-security-code" placeholder="Enter the 6-digit code" required type="text" />
          <Button type="submit">Verify and enable MFA</Button>
        </form>
      </div>

      <p v-if="errorMessage" class="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#8a3a2a]">{{ errorMessage }}</p>
    </div>
  </Card>
</template>

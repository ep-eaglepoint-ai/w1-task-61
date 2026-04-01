<script setup lang="ts">
import { shallowRef } from 'vue'

import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'

const props = defineProps<{
  errorMessage: string
  recoveryCodes: string[]
  secretBase32: string
  setupRequired: boolean
}>()

const emit = defineEmits<{
  submit: [payload: { code: string }]
}>()

const code = shallowRef('')

function handleSubmit() {
  emit('submit', { code: code.value })
}
</script>

<template>
  <Card class="p-6 md:p-7">
    <div class="space-y-5">
      <div class="space-y-2">
        <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">MFA challenge</p>
        <div>
          <h2 class="text-3xl">{{ props.setupRequired ? 'Set up your TOTP authenticator' : 'Verify your TOTP code' }}</h2>
          <p class="mt-2 text-sm leading-6 text-[color:var(--foreground-soft)]">
            {{ props.setupRequired
              ? 'Scan or enter the secret in your authenticator app, then confirm the first code to finish enrollment.'
              : 'Complete the second factor before LeaseOps issues a signed session for inventory and customer-service actions.' }}
          </p>
        </div>
      </div>

      <div v-if="props.setupRequired" class="rounded-[24px] border border-[color:var(--outline)] bg-[rgba(227,235,252,0.32)] px-4 py-4 text-sm text-[color:var(--foreground-soft)]">
        <p class="font-semibold text-[color:var(--foreground)]">Secret</p>
        <p class="mt-1 font-mono text-xs break-all">{{ props.secretBase32 }}</p>
        <div v-if="props.recoveryCodes.length" class="mt-3">
          <p class="font-semibold text-[color:var(--foreground)]">Recovery codes</p>
          <p class="mt-1">Store these in a secure offline location:</p>
          <div class="mt-2 flex flex-wrap gap-2">
            <span v-for="codeValue in props.recoveryCodes" :key="codeValue" class="rounded-full bg-white px-3 py-1 font-mono text-xs text-[color:var(--foreground)]">
              {{ codeValue }}
            </span>
          </div>
        </div>
      </div>

      <form class="grid gap-4" @submit.prevent="handleSubmit">
        <label class="grid gap-2 text-sm">
          <span class="font-medium text-[color:var(--foreground)]">Authentication code</span>
          <input
            v-model="code"
            autocomplete="one-time-code"
            class="h-12 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4 outline-none transition focus:border-[color:var(--primary)]"
            inputmode="numeric"
            maxlength="6"
            name="totp-code"
            required
            type="text"
          />
        </label>

        <p v-if="props.errorMessage" class="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#8a3a2a]">
          {{ props.errorMessage }}
        </p>

         <Button class="w-full" type="submit">{{ props.setupRequired ? 'Complete MFA setup' : 'Verify code' }}</Button>
      </form>
    </div>
  </Card>
</template>

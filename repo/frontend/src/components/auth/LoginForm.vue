<script setup lang="ts">
import { reactive } from 'vue'

import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'

const props = defineProps<{
  isSubmitting: boolean
  errorMessage: string
}>()

const emit = defineEmits<{
  submit: [payload: { username: string; password: string }]
}>()

const form = reactive({
  username: '',
  password: '',
})

function handleSubmit() {
  emit('submit', {
    username: form.username,
    password: form.password,
  })
}
</script>

<template>
  <Card class="p-6 md:p-7">
    <div class="space-y-5">
      <div class="space-y-2">
        <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Secure sign-in</p>
        <div>
          <h2 class="text-3xl">Workspace access</h2>
          <p class="mt-2 text-sm leading-6 text-[color:var(--foreground-soft)]">
            Use an authorized account assigned to your role to enter the workspaces available in this deployment.
          </p>
        </div>
      </div>

      <form class="grid gap-4" @submit.prevent="handleSubmit">
        <label class="grid gap-2 text-sm">
          <span class="font-medium text-[color:var(--foreground)]">Username</span>
          <input
            v-model="form.username"
            autocomplete="username"
            class="h-12 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4 outline-none transition focus:border-[color:var(--primary)]"
            name="username"
            required
            type="text"
          />
        </label>

        <label class="grid gap-2 text-sm">
          <span class="font-medium text-[color:var(--foreground)]">Password</span>
          <input
            v-model="form.password"
            autocomplete="current-password"
            class="h-12 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4 outline-none transition focus:border-[color:var(--primary)]"
            name="password"
            required
            type="password"
          />
        </label>

        <p v-if="props.errorMessage" class="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#8a3a2a]">
          {{ props.errorMessage }}
        </p>

        <Button class="w-full" type="submit">
          {{ isSubmitting ? 'Signing in...' : 'Sign in' }}
        </Button>
      </form>
    </div>
  </Card>
</template>

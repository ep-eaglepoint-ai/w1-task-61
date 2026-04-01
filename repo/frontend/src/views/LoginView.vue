<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useRoute, useRouter } from 'vue-router'

import LoginForm from '@/components/auth/LoginForm.vue'
import MfaForm from '@/components/auth/MfaForm.vue'
import { resolveAuthorizedLandingRoute } from '@/router'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()
const { authError, loginState, mfaRecoveryCodes, mfaSecretBase32 } = storeToRefs(authStore)
const route = useRoute()
const router = useRouter()

async function navigateAfterAuthentication() {
  if (!authStore.isAuthenticated) {
    return
  }

  const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : null
  await router.replace(redirect ?? resolveAuthorizedLandingRoute(authStore))
}

async function handleLogin(payload: { username: string; password: string }) {
  await authStore.login(payload.username, payload.password)
  await navigateAfterAuthentication()
}

async function handleMfa(payload: { code: string }) {
  if (loginState.value === 'mfa_setup_required') {
    await authStore.completeMfaEnrollment(payload.code)
    return
  }

  await authStore.verifyMfa(payload.code)
  await navigateAfterAuthentication()
}
</script>

<template>
  <section class="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
    <div class="rounded-[32px] border border-[color:var(--outline)] bg-[color:var(--surface)] p-7 shadow-[0_28px_70px_rgba(20,44,70,0.08)]">
      <p class="text-xs uppercase tracking-[0.2em] text-[color:var(--foreground-muted)]">LeaseOps control center</p>
      <h2 class="mt-3 text-4xl leading-tight md:text-5xl">Secure sign-in for inventory, customer service, billing, operations, and audit workspaces.</h2>
      <p class="mt-4 max-w-2xl text-base leading-7 text-[color:var(--foreground-soft)]">
        Use your assigned credentials to access role-based tools for warehouse traceability, order lifecycle handling, payment reconciliation, and governance oversight on the local network.
      </p>
    </div>

    <LoginForm v-if="loginState !== 'mfa_required' && loginState !== 'mfa_setup_required'" :error-message="authError" :is-submitting="loginState === 'submitting'" @submit="handleLogin" />
    <MfaForm
      v-else
      :error-message="authError"
      :recovery-codes="mfaRecoveryCodes"
      :secret-base32="mfaSecretBase32"
      :setup-required="loginState === 'mfa_setup_required'"
      @submit="handleMfa"
    />
  </section>
</template>

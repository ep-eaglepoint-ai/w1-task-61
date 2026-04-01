<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { onMounted, shallowRef } from 'vue'

import RouteLoadingState from '@/components/app/RouteLoadingState.vue'
import SecurityMfaPanel from '@/components/admin/SecurityMfaPanel.vue'
import SessionListPanel from '@/components/admin/SessionListPanel.vue'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()
const { accountMfaSetupOpen, authError, currentUser, isSessionTransitioning, mfaRecoveryCodes, mfaSecretBase32, sessions } = storeToRefs(authStore)
const isInitializing = shallowRef(true)

onMounted(async () => {
  await authStore.loadUserData()
  isInitializing.value = false
})

function handleRevokeSession(sessionId: string) {
  void authStore.revokeSession(sessionId)
}

function handleStartOwnMfaEnrollment() {
  void authStore.startMfaEnrollment()
}

function handleResetOwnMfa() {
  void authStore.resetOwnMfa()
}

function handleCompleteOwnMfa(code: string) {
  void authStore.completeMfaEnrollment(code)
}
</script>

<template>
  <RouteLoadingState
    v-if="isInitializing || isSessionTransitioning"
    description="Rebuilding account security state and device sessions for the active user."
    title="Preparing account workspace"
  />
  <div v-else class="grid gap-5">
    <SecurityMfaPanel
      :current-user="currentUser"
      :error-message="authError"
      :is-setup-open="accountMfaSetupOpen"
      :recovery-codes="mfaRecoveryCodes"
      :secret-base32="mfaSecretBase32"
      @complete-enrollment="handleCompleteOwnMfa"
      @reset-enrollment="handleResetOwnMfa"
      @start-enrollment="handleStartOwnMfaEnrollment"
    />
    <SessionListPanel :sessions="sessions" @revoke="handleRevokeSession" />
  </div>
</template>

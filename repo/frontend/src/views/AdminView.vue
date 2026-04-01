<script setup lang="ts">
import type { AppRole } from '@leaseops/shared'
import { storeToRefs } from 'pinia'

import CreateUserForm from '@/components/admin/CreateUserForm.vue'
import ManagedSessionInventoryPanel from '@/components/admin/ManagedSessionInventoryPanel.vue'
import UserListPanel from '@/components/admin/UserListPanel.vue'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()
const { managedSessions, users } = storeToRefs(authStore)

function handleCreateUser(payload: {
  username: string
  display_name: string
  email: string
  password: string
  require_mfa: boolean
  roles: AppRole[]
}) {
  void authStore.createUser(payload)
}

function handleRevokeSession(sessionId: string) {
  void authStore.revokeSession(sessionId)
}

function handleResetMfa(userId: string) {
  void authStore.resetUserMfa(userId)
}
</script>

<template>
  <div class="grid gap-5">
    <section class="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
      <CreateUserForm @submit="handleCreateUser" />
      <ManagedSessionInventoryPanel :sessions="managedSessions" @revoke="handleRevokeSession" />
    </section>

    <UserListPanel :users="users" @reset-mfa="handleResetMfa" />
  </div>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { onMounted } from 'vue'

import { useSystemBootstrap } from '@/composables/useSystemBootstrap'
import AdminView from '@/views/AdminView.vue'
import LoginView from '@/views/LoginView.vue'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()
const { isAuthenticated } = storeToRefs(authStore)

useSystemBootstrap()

onMounted(() => {
  void authStore.bootstrapSession()
})
</script>

<template>
  <AdminView v-if="isAuthenticated" />
  <LoginView v-else />
</template>

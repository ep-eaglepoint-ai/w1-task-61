<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { onMounted, shallowRef } from 'vue'

import RouteLoadingState from '@/components/app/RouteLoadingState.vue'
import OperationsWorkspace from '@/components/operations/OperationsWorkspace.vue'
import { useAuthStore } from '@/stores/auth'
import { useOperationsStore } from '@/stores/operations'

const authStore = useAuthStore()
const operationsStore = useOperationsStore()
const { isSessionTransitioning } = storeToRefs(authStore)
const isInitializing = shallowRef(true)

onMounted(async () => {
  await operationsStore.loadWorkspaceData()
  isInitializing.value = false
})
</script>

<template>
  <RouteLoadingState
    v-if="isInitializing || isSessionTransitioning"
    description="Loading announcements, campaigns, training content, and profile guidance for the active user."
    title="Preparing operations workspace"
  />
  <OperationsWorkspace v-else />
</template>

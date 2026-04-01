<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { onMounted, shallowRef } from 'vue'

import RouteLoadingState from '@/components/app/RouteLoadingState.vue'
import GovernanceWorkspace from '@/components/governance/GovernanceWorkspace.vue'
import { useAuthStore } from '@/stores/auth'
import { useGovernanceStore } from '@/stores/governance'

const authStore = useAuthStore()
const governanceStore = useGovernanceStore()
const { isSessionTransitioning } = storeToRefs(authStore)
const isInitializing = shallowRef(true)

onMounted(async () => {
  await governanceStore.loadWorkspaceData()
  isInitializing.value = false
})
</script>

<template>
  <RouteLoadingState
    v-if="isInitializing || isSessionTransitioning"
    description="Loading audit, rollout, monitoring, and data-quality state for the current session."
    title="Preparing governance workspace"
  />
  <GovernanceWorkspace v-else />
</template>

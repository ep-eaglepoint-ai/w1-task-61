<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { onMounted, shallowRef } from 'vue'

import RouteLoadingState from '@/components/app/RouteLoadingState.vue'
import BillingWorkspace from '@/components/billing/BillingWorkspace.vue'
import { useAuthStore } from '@/stores/auth'
import { useBillingStore } from '@/stores/billing'

const authStore = useAuthStore()
const billingStore = useBillingStore()
const { isSessionTransitioning } = storeToRefs(authStore)
const isInitializing = shallowRef(true)

onMounted(async () => {
  await billingStore.loadWorkspaceData()
  isInitializing.value = false
})
</script>

<template>
  <RouteLoadingState
    v-if="isInitializing || isSessionTransitioning"
    description="Loading authorized schedules, bills, payments, and reconciliation data."
    title="Preparing billing workspace"
  />
  <BillingWorkspace v-else />
</template>

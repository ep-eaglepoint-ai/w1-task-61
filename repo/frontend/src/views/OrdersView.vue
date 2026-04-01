<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { onMounted, shallowRef } from 'vue'

import RouteLoadingState from '@/components/app/RouteLoadingState.vue'
import OrdersWorkspace from '@/components/orders/OrdersWorkspace.vue'
import { useAuthStore } from '@/stores/auth'
import { useOrdersStore } from '@/stores/orders'

const authStore = useAuthStore()
const ordersStore = useOrdersStore()
const { isSessionTransitioning } = storeToRefs(authStore)
const isInitializing = shallowRef(true)

onMounted(async () => {
  await ordersStore.loadWorkspaceData()
  isInitializing.value = false
})
</script>

<template>
  <RouteLoadingState
    v-if="isInitializing || isSessionTransitioning"
    description="Loading customer, order, pricing, and fulfillment data for the active session."
    title="Preparing orders workspace"
  />
  <OrdersWorkspace v-else />
</template>

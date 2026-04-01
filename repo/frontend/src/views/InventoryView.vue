<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { onMounted, shallowRef } from 'vue'

import RouteLoadingState from '@/components/app/RouteLoadingState.vue'
import InventoryWorkspace from '@/components/inventory/InventoryWorkspace.vue'
import { useAuthStore } from '@/stores/auth'
import { useInventoryStore } from '@/stores/inventory'

const authStore = useAuthStore()
const inventoryStore = useInventoryStore()
const { isSessionTransitioning } = storeToRefs(authStore)
const isInitializing = shallowRef(true)

onMounted(async () => {
  await inventoryStore.loadInventoryData()
  isInitializing.value = false
})
</script>

<template>
  <RouteLoadingState
    v-if="isInitializing || isSessionTransitioning"
    description="Loading authorized inventory balances, ledger history, and traceability state."
    title="Preparing inventory workspace"
  />
  <InventoryWorkspace v-else />
</template>

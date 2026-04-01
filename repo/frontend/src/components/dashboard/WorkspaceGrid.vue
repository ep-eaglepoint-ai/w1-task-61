<script setup lang="ts">
import type { AppModuleDefinition } from '@leaseops/shared'

import WorkspaceCard from './WorkspaceCard.vue'

defineProps<{
  modules: AppModuleDefinition[]
}>()
</script>

<template>
  <section class="grid grid-cols-1 gap-5 xl:grid-cols-2 2xl:grid-cols-3">
    <WorkspaceCard v-for="module in modules" :key="module.key" :module="module" />
  </section>
</template>

<script setup lang="ts">
import type { AppModuleDefinition } from '@leaseops/shared'
import { ShieldCheck } from 'lucide-vue-next'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'

import Badge from '@/components/ui/Badge.vue'
import Card from '@/components/ui/Card.vue'
import { moduleRouteNameByKey } from '@/router'
import { useAuthStore } from '@/stores/auth'

const props = defineProps<{
  module: AppModuleDefinition
}>()

const authStore = useAuthStore()

const routeTarget = computed(() => {
  switch (props.module.key) {
    case 'admin':
      return authStore.isAdministrator ? { name: moduleRouteNameByKey.admin } : null
    case 'inventory':
      return authStore.hasPermission('inventory.read') ? { name: moduleRouteNameByKey.inventory } : null
    case 'orders':
      return authStore.hasPermission('orders.read') ? { name: moduleRouteNameByKey.orders } : null
    case 'billing':
      return authStore.hasPermission('billing.read') ? { name: moduleRouteNameByKey.billing } : null
    case 'operations':
      return authStore.hasPermission('training.read') || authStore.hasPermission('operations.publish')
        ? { name: moduleRouteNameByKey.operations }
        : null
    case 'governance':
    case 'audit':
      return authStore.hasPermission('audit.read') || authStore.hasPermission('monitoring.read') || authStore.hasPermission('flags.manage')
        ? { name: moduleRouteNameByKey.governance }
        : null
    default:
      return null
  }
})
</script>

<template>
  <Card class="flex h-full flex-col gap-5 p-6">
    <div class="flex items-start justify-between gap-4">
      <div class="space-y-3">
        <div class="flex flex-wrap gap-2">
          <Badge variant="accent">{{ module.primaryRole.replaceAll('_', ' ') }}</Badge>
          <Badge :variant="routeTarget ? 'subtle' : 'default'">
            {{ routeTarget ? 'Workspace access' : 'Access restricted' }}
          </Badge>
        </div>
        <div class="space-y-2">
          <h2 class="text-2xl leading-tight">{{ module.label }}</h2>
          <p class="max-w-sm text-sm leading-6 text-[color:var(--foreground-soft)]">
            {{ module.summary }}
          </p>
        </div>
      </div>
      <div class="rounded-full bg-white/75 p-3 text-[color:var(--primary)] shadow-[inset_0_0_0_1px_rgba(21,45,72,0.08)]">
        <ShieldCheck class="size-5" />
      </div>
    </div>

    <ul class="grid gap-2 text-sm text-[color:var(--foreground)]">
      <li v-for="highlight in module.highlights" :key="highlight" class="flex items-center gap-2">
        <span class="size-1.5 rounded-full bg-[color:var(--accent-strong)]" />
        <span>{{ highlight }}</span>
      </li>
    </ul>

    <div class="mt-auto flex items-center justify-between gap-4 pt-2">
      <p class="text-xs uppercase tracking-[0.16em] text-[color:var(--foreground-muted)]">Role workspace</p>
      <RouterLink v-if="routeTarget" :to="routeTarget">
        <p class="text-sm font-medium text-[color:var(--primary)]">Open workspace</p>
      </RouterLink>
      <p v-else class="text-sm font-medium text-[color:var(--foreground-soft)]">
        Access is managed by your administrator.
      </p>
    </div>
  </Card>
</template>

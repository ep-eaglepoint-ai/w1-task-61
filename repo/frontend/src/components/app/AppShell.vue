<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, onMounted, onUnmounted } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { LogOut } from 'lucide-vue-next'

import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import { moduleRouteNameByKey } from '@/router'
import { useAuthStore } from '@/stores/auth'
import { useAppMetaStore } from '@/stores/appMeta'

const appMetaStore = useAppMetaStore()
const { appName, environmentLabel, version } = storeToRefs(appMetaStore)
const authStore = useAuthStore()
const { currentUser, isAuthenticated, isSessionTransitioning } = storeToRefs(authStore)
const router = useRouter()
const route = useRoute()

const navigationItems = computed(() => {
  if (!isAuthenticated.value) {
    return []
  }

  return [
    { label: 'Dashboard', routeName: 'dashboard', visible: true },
    { label: 'Account', routeName: 'account', visible: true },
    { label: 'Admin', routeName: moduleRouteNameByKey.admin, visible: authStore.isAdministrator },
    { label: 'Inventory', routeName: moduleRouteNameByKey.inventory, visible: authStore.hasPermission('inventory.read') },
    { label: 'Orders', routeName: moduleRouteNameByKey.orders, visible: authStore.hasPermission('orders.read') },
    { label: 'Billing', routeName: moduleRouteNameByKey.billing, visible: authStore.hasPermission('billing.read') },
    {
      label: 'Operations',
      routeName: moduleRouteNameByKey.operations,
      visible: authStore.hasPermission('training.read') || authStore.hasPermission('operations.publish'),
    },
    {
      label: 'Governance',
      routeName: moduleRouteNameByKey.governance,
      visible: authStore.hasPermission('audit.read') || authStore.hasPermission('monitoring.read') || authStore.hasPermission('flags.manage'),
    },
  ].filter((item) => item.visible)
})

async function handleLogout() {
  await authStore.logout()
  await router.replace({ name: 'login' })
}

async function handleSessionInvalidation() {
  await authStore.handleSessionInvalidation()

  if (route.meta.requiresAuth) {
    await router.replace({ name: 'login' })
  }
}

onMounted(() => {
  window.addEventListener('leaseops:session-invalid', handleSessionInvalidation)
})

onUnmounted(() => {
  window.removeEventListener('leaseops:session-invalid', handleSessionInvalidation)
})
</script>

<template>
  <div class="relative min-h-screen overflow-hidden px-5 py-6 md:px-8 md:py-8">
    <div class="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.88),transparent_33%),radial-gradient(circle_at_80%_16%,rgba(127,198,194,0.18),transparent_22%)]" />

    <header class="relative mb-7 flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
      <div class="max-w-4xl space-y-3">
        <p class="text-xs uppercase tracking-[0.22em] text-[color:var(--foreground-muted)]">
          LeaseOps Offline Operations Suite
        </p>
        <h1 class="max-w-4xl text-4xl leading-none md:text-6xl">{{ appName }}</h1>
      </div>

      <div class="flex flex-wrap gap-2">
        <Badge v-if="isAuthenticated && currentUser" variant="accent">{{ currentUser.display_name }}</Badge>
        <Badge>{{ environmentLabel }}</Badge>
        <Badge variant="subtle">v{{ version }}</Badge>
        <Button v-if="isAuthenticated" size="sm" variant="secondary" @click="handleLogout">
          <LogOut class="size-4" />
          Sign out
        </Button>
      </div>
    </header>

    <nav v-if="isAuthenticated" class="relative mb-6 flex flex-wrap gap-2">
      <RouterLink v-for="item in navigationItems" :key="item.routeName" :to="{ name: item.routeName }">
        <Button :variant="route.name === item.routeName ? 'default' : 'ghost'" size="sm">{{ item.label }}</Button>
      </RouterLink>
    </nav>

    <main class="relative">
      <div
        v-if="isAuthenticated && isSessionTransitioning"
        class="rounded-[28px] border border-[color:var(--outline)] bg-white/82 p-6 text-sm text-[color:var(--foreground-soft)] shadow-[0_24px_54px_rgba(20,44,70,0.08)]"
      >
        Rebuilding session state and clearing protected workspace caches...
      </div>
      <RouterView v-else />
    </main>
  </div>
</template>

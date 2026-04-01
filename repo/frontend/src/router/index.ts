import type { AppRole } from '@leaseops/shared'
import type { RouteLocationNormalized } from 'vue-router'

import { createRouter, createWebHistory } from 'vue-router'

import { useAuthStore } from '@/stores/auth'

export const moduleRouteNameByKey = {
  admin: 'admin',
  billing: 'billing',
  governance: 'governance',
  inventory: 'inventory',
  operations: 'operations',
  orders: 'orders',
} as const

interface AppRouteMeta {
  permissionsAny?: string[]
  requiresAuth?: boolean
  requiresGuest?: boolean
  rolesAny?: AppRole[]
}

function readRouteMeta(route: RouteLocationNormalized): AppRouteMeta {
  return route.meta as AppRouteMeta
}

export function resolveAuthorizedLandingRoute(authStore: ReturnType<typeof useAuthStore>) {
  if (authStore.isAuthenticated) {
    return { name: 'dashboard' as const }
  }

  return { name: 'login' as const }
}

export function createAppRouter() {
  const router = createRouter({
    history: createWebHistory(),
    routes: [
      {
        path: '/',
        redirect: { name: 'dashboard' },
      },
      {
        path: '/login',
        name: 'login',
        component: () => import('@/views/LoginView.vue'),
        meta: { requiresGuest: true },
      },
      {
        path: '/dashboard',
        name: 'dashboard',
        component: () => import('@/views/DashboardView.vue'),
        meta: { requiresAuth: true },
      },
      {
        path: '/account',
        name: 'account',
        component: () => import('@/views/AccountView.vue'),
        meta: { requiresAuth: true },
      },
      {
        path: '/admin',
        name: 'admin',
        component: () => import('@/views/AdminRouteView.vue'),
        meta: { requiresAuth: true, rolesAny: ['administrator'] },
      },
      {
        path: '/inventory',
        name: 'inventory',
        component: () => import('@/views/InventoryView.vue'),
        meta: { requiresAuth: true, permissionsAny: ['inventory.read'] },
      },
      {
        path: '/orders',
        name: 'orders',
        component: () => import('@/views/OrdersView.vue'),
        meta: { requiresAuth: true, permissionsAny: ['orders.read'] },
      },
      {
        path: '/billing',
        name: 'billing',
        component: () => import('@/views/BillingView.vue'),
        meta: { requiresAuth: true, permissionsAny: ['billing.read'] },
      },
      {
        path: '/operations',
        name: 'operations',
        component: () => import('@/views/OperationsView.vue'),
        meta: { requiresAuth: true, permissionsAny: ['training.read', 'operations.publish'] },
      },
      {
        path: '/governance',
        name: 'governance',
        component: () => import('@/views/GovernanceView.vue'),
        meta: { requiresAuth: true, permissionsAny: ['audit.read', 'monitoring.read', 'flags.manage'] },
      },
      {
        path: '/forbidden',
        name: 'forbidden',
        component: () => import('@/views/ForbiddenView.vue'),
      },
    ],
  })

  router.beforeEach(async (to) => {
    const authStore = useAuthStore()
    await authStore.ensureSessionBootstrapped()

    const meta = readRouteMeta(to)

    if (meta.requiresGuest && authStore.isAuthenticated) {
      return resolveAuthorizedLandingRoute(authStore)
    }

    if (meta.requiresAuth && !authStore.isAuthenticated) {
      return {
        name: 'login',
        query: to.fullPath === '/dashboard' ? undefined : { redirect: to.fullPath },
      }
    }

    if (meta.rolesAny && !meta.rolesAny.some((role) => authStore.currentUser?.roles.includes(role))) {
      return { name: 'forbidden' }
    }

    if (meta.permissionsAny && !meta.permissionsAny.some((permission) => authStore.hasPermission(permission))) {
      return { name: 'forbidden' }
    }

    return true
  })

  return router
}

export const router = createAppRouter()

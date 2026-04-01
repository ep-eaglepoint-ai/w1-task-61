import type { AuthenticatedUser, BillSummary } from '@leaseops/shared'

import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const apiMocks = vi.hoisted(() => ({
  getJson: vi.fn(),
  getReadableCookie: vi.fn(),
  requestJson: vi.fn(),
}))

vi.mock('@/lib/api', () => apiMocks)

import AppShell from '@/components/app/AppShell.vue'
import { createAppRouter } from '@/router'
import { useAuthStore } from '@/stores/auth'

function createUser(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    id: overrides.id ?? 'user_admin',
    username: overrides.username ?? 'admin',
    display_name: overrides.display_name ?? 'Admin User',
    roles: overrides.roles ?? ['administrator'],
    permissions: overrides.permissions ?? ['inventory.read', 'billing.read', 'users.manage'],
    require_mfa: false,
    mfa_enrolled: false,
  }
}

function createBillSummary(customerName: string): BillSummary {
  return {
    id: 'bill_1',
    bill_number: 'BIL-1',
    invoice_number: null,
    receipt_number: null,
    customer_id: 'customer_1',
    customer_name: customerName,
    order_id: null,
    order_number: null,
    bill_type: 'supplemental',
    status: 'issued',
    due_at: '2026-04-01T00:00:00.000Z',
    total_minor: 2500,
    balance_minor: 2500,
    currency: 'USD',
    created_at: '2026-04-01T00:00:00.000Z',
  }
}

function installApiMocks() {
  apiMocks.getReadableCookie.mockReturnValue('')
  apiMocks.requestJson.mockImplementation(async (path: string, options?: { body?: { username?: string } }) => {
    if (path === '/api/v1/auth/login' && options?.body?.username === 'user-a') {
      return {
        login_status: 'authenticated',
        access_token: 'token-a',
        csrf_token: 'csrf-a',
        expires_in_seconds: 1800,
        user: createUser({ id: 'user_a', username: 'user-a', display_name: 'User A', permissions: ['billing.read'] }),
      }
    }

    if (path === '/api/v1/auth/login' && options?.body?.username === 'user-b') {
      return {
        login_status: 'authenticated',
        access_token: 'token-b',
        csrf_token: 'csrf-b',
        expires_in_seconds: 1800,
        user: createUser({ id: 'user_b', username: 'user-b', display_name: 'User B', roles: ['warehouse_clerk'], permissions: ['inventory.read'] }),
      }
    }

    if (path === '/api/v1/auth/logout') {
      return { success: true }
    }

    return null
  })

  apiMocks.getJson.mockImplementation(async (path: string, options?: { accessToken?: string }) => {
    if (path === '/api/v1/auth/me') {
      if (options?.accessToken === 'token-ops-publish') {
        return createUser({ id: 'user_ops_publish', username: 'ops-publish', display_name: 'Ops Publisher', permissions: ['operations.publish'] })
      }

      if (options?.accessToken === 'token-monitoring') {
        return createUser({ id: 'user_monitoring', username: 'monitoring', display_name: 'Monitoring User', permissions: ['monitoring.read'] })
      }

      return options?.accessToken === 'token-b'
        ? createUser({ id: 'user_b', username: 'user-b', display_name: 'User B', roles: ['warehouse_clerk'], permissions: ['inventory.read'] })
        : createUser({ id: 'user_a', username: 'user-a', display_name: 'User A', permissions: ['billing.read'] })
    }

    if (options?.accessToken === 'token-ops-publish' && path.startsWith('/api/v1/operations/')) {
      throw new Error(`Unexpected training.read fetch for ${path}`)
    }

    if (options?.accessToken === 'token-monitoring' && (path === '/api/v1/flags' || path === '/api/v1/experiments' || path.startsWith('/api/v1/audit/'))) {
      throw new Error(`Unexpected unrelated governance fetch for ${path}`)
    }

    if (path === '/api/v1/auth/sessions' || path === '/api/v1/admin/sessions' || path === '/api/v1/admin/users') {
      return []
    }

    if (path === '/api/v1/billing/schedules' || path === '/api/v1/billing/generation-runs' || path === '/api/v1/orders' || path === '/api/v1/customers') {
      return []
    }

    if (path === '/api/v1/bills') {
      return options?.accessToken === 'token-a' ? [createBillSummary('Customer A Visible')] : []
    }

    if (path === '/api/v1/bills/bill_1') {
      return {
        ...createBillSummary('Customer A Visible'),
        lines: [],
        invoice: null,
        receipt: null,
      }
    }

    if (path === '/api/v1/payments/offline-postings' || path === '/api/v1/payments/wechat/statement-imports' || path === '/api/v1/payments/reconciliation-runs' || path === '/api/v1/payments/fund-ledger') {
      return []
    }

    if (path === '/api/v1/locations/tree' || path === '/api/v1/items' || path === '/api/v1/inventory/balances' || path === '/api/v1/inventory/ledger' || path === '/api/v1/inventory/snapshots') {
      return []
    }

    return []
  })
}

async function mountShellAt(path: string, seedAuth?: { accessToken: string; user: AuthenticatedUser }) {
  const pinia = createPinia()
  setActivePinia(pinia)
  installApiMocks()

  const router = createAppRouter()
  const authStore = useAuthStore()
  authStore.sessionState = 'ready'

  if (seedAuth) {
    authStore.accessToken = seedAuth.accessToken
    authStore.csrfToken = `csrf-${seedAuth.user.id}`
    authStore.currentUser = seedAuth.user
    authStore.loginState = 'authenticated'
  }

  const wrapper = mount(AppShell, {
    global: {
      plugins: [pinia, router],
    },
  })

  await router.push(path)
  await router.isReady()
  await flushPromises()

  return { authStore, router, wrapper }
}

describe('router integration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('redirects unauthenticated users away from protected routes', async () => {
    const { router, wrapper } = await mountShellAt('/inventory')

    expect(router.currentRoute.value.name).toBe('login')
    expect(wrapper.text()).toContain('Secure sign-in for inventory, customer service, billing, operations, and audit workspaces.')
  })

  it('allows authorized entry into a protected workspace route', async () => {
    const { router, wrapper } = await mountShellAt('/inventory', {
      accessToken: 'token-inventory',
      user: createUser({ roles: ['warehouse_clerk'], permissions: ['inventory.read'] }),
    })

    expect(router.currentRoute.value.name).toBe('inventory')
    expect(wrapper.text()).toContain('Movement history')
  })

  it('rejects unauthorized protected-route navigation with a forbidden state', async () => {
    const { router, wrapper } = await mountShellAt('/billing', {
      accessToken: 'token-inventory',
      user: createUser({ roles: ['warehouse_clerk'], permissions: ['inventory.read'] }),
    })

    expect(router.currentRoute.value.name).toBe('forbidden')
    expect(wrapper.text()).toContain('This workspace is not available to the current account.')
  })

  it('rejects non-admin direct navigation to the admin route', async () => {
    const { router, wrapper } = await mountShellAt('/admin', {
      accessToken: 'token-orders',
      user: createUser({ roles: ['customer_service_agent'], permissions: ['orders.read', 'training.read'] }),
    })

    expect(router.currentRoute.value.name).toBe('forbidden')
    expect(wrapper.text()).toContain('This workspace is not available to the current account.')
  })

  it('loads the operations workspace for publish-only users without unrelated training bootstrap failures', async () => {
    const { router, wrapper } = await mountShellAt('/operations', {
      accessToken: 'token-ops-publish',
      user: createUser({ roles: ['operations_manager'], permissions: ['operations.publish'] }),
    })

    expect(router.currentRoute.value.name).toBe('operations')
    expect(wrapper.text()).toContain('Publish internal notices')
    expect(wrapper.text()).not.toContain('Unexpected training.read fetch')
  })

  it('loads the governance workspace for monitoring-only users without unrelated audit bootstrap failures', async () => {
    const { router, wrapper } = await mountShellAt('/governance', {
      accessToken: 'token-monitoring',
      user: createUser({ roles: ['auditor'], permissions: ['monitoring.read'] }),
    })

    expect(router.currentRoute.value.name).toBe('governance')
    expect(wrapper.text()).toContain('Scheduled jobs, metrics, and continuity checks')
    expect(wrapper.text()).not.toContain('Unexpected unrelated governance fetch')
  })
})

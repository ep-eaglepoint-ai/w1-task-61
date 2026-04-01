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
    id: overrides.id ?? 'user_a',
    username: overrides.username ?? 'user-a',
    display_name: overrides.display_name ?? 'User A',
    roles: overrides.roles ?? ['billing_specialist'],
    permissions: overrides.permissions ?? ['billing.read'],
    require_mfa: false,
    mfa_enrolled: false,
  }
}

function createBillSummary(customerName: string): BillSummary {
  return {
    id: 'bill_a',
    bill_number: 'BIL-A',
    invoice_number: null,
    receipt_number: null,
    customer_id: 'customer_a',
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
      return options?.accessToken === 'token-b'
        ? createUser({ id: 'user_b', username: 'user-b', display_name: 'User B', roles: ['warehouse_clerk'], permissions: ['inventory.read'] })
        : createUser({ id: 'user_a', username: 'user-a', display_name: 'User A', permissions: ['billing.read'] })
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

    if (path === '/api/v1/bills/bill_a') {
      return {
        ...createBillSummary('Customer A Visible'),
        lines: [{ id: 1, description: 'Customer A Visible', amount_minor: 2500, quantity: 1 }],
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

describe('AppShell session isolation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    installApiMocks()
  })

  it('clears prior-user domain data before a new authenticated session renders', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const router = createAppRouter()
    const authStore = useAuthStore()
    authStore.sessionState = 'ready'

    const wrapper = mount(AppShell, {
      global: {
        plugins: [pinia, router],
      },
    })

    await router.push('/login')
    await router.isReady()

    await authStore.login('user-a', 'password')
    await router.replace({ name: 'billing' })
    await flushPromises()

    expect(wrapper.text()).toContain('Customer A Visible')

    await authStore.logout()
    await router.replace({ name: 'login' })
    await flushPromises()

    expect(wrapper.text()).not.toContain('Customer A Visible')

    await authStore.login('user-b', 'password')
    expect(wrapper.text()).not.toContain('Customer A Visible')

    await router.replace({ name: 'inventory' })
    await flushPromises()

    expect(wrapper.text()).toContain('Movement history')
    expect(wrapper.text()).not.toContain('Customer A Visible')
  })
})

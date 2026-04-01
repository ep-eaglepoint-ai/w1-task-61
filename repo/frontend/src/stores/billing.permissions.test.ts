import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const apiMocks = vi.hoisted(() => ({
  getJson: vi.fn(),
  getReadableCookie: vi.fn(),
  requestJson: vi.fn(),
}))

vi.mock('@/lib/api', () => apiMocks)

import { useAuthStore } from '@/stores/auth'
import { useBillingStore } from '@/stores/billing'

describe('billing store permission guards', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setActivePinia(createPinia())
  })

  it('blocks billing generation mutations when billing.generate is absent', async () => {
    const authStore = useAuthStore()
    authStore.accessToken = 'token-limited'
    authStore.csrfToken = 'csrf-limited'
    authStore.currentUser = {
      id: 'user_limited',
      username: 'limited',
      display_name: 'Limited User',
      roles: ['billing_specialist'],
      permissions: ['billing.read'],
      require_mfa: false,
      mfa_enrolled: false,
    }
    authStore.loginState = 'authenticated'

    const billingStore = useBillingStore()
    await billingStore.runGeneration({ run_type: 'monthly' })

    expect(apiMocks.requestJson).not.toHaveBeenCalled()
    expect(billingStore.billingError).toBe('You do not have permission to trigger billing generation runs.')
  })
})

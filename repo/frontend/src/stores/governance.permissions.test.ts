import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const apiMocks = vi.hoisted(() => ({
  getJson: vi.fn(),
  getReadableCookie: vi.fn(),
  requestJson: vi.fn(),
}))

vi.mock('@/lib/api', () => apiMocks)

import { useAuthStore } from '@/stores/auth'
import { useGovernanceStore } from '@/stores/governance'

describe('governance store permission guards', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setActivePinia(createPinia())
  })

  it('blocks monitoring generation when monitoring permission is absent', async () => {
    const authStore = useAuthStore()
    authStore.accessToken = 'token-audit'
    authStore.csrfToken = 'csrf-audit'
    authStore.currentUser = {
      id: 'user_auditor',
      username: 'auditor',
      display_name: 'Auditor',
      roles: ['auditor'],
      permissions: ['audit.read'],
      require_mfa: false,
      mfa_enrolled: false,
    }
    authStore.loginState = 'authenticated'

    const governanceStore = useGovernanceStore()
    await governanceStore.generateMonitoring()

    expect(apiMocks.requestJson).not.toHaveBeenCalled()
    expect(governanceStore.governanceError).toBe('You do not have permission to generate monitoring rollups.')
  })
})

import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import FlagsPanel from './FlagsPanel.vue'

describe('FlagsPanel', () => {
  it('renders read-only rollout state when flags.manage is absent', () => {
    const wrapper = mount(FlagsPanel, {
      props: {
        canManageFlags: false,
        errorMessage: '',
        featureFlags: [
          {
            id: 'flag_1',
            flag_key: 'ops-banner',
            label: 'Ops banner',
            description: 'Controls operations banner rollout.',
            status: 'active',
            rollout_percent: 100,
            allowed_roles: ['auditor'],
            created_at: '2026-04-01T00:00:00Z',
          },
        ],
        isSubmitting: false,
      },
    })

    expect(wrapper.text()).toContain('can review rollout state but cannot create or transition feature flags')
    expect(wrapper.find('input[name="flag-key"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Activate')
    expect(wrapper.text()).toContain('Ops banner')
  })
})

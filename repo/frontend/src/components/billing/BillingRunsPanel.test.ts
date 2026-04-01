import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import BillingRunsPanel from './BillingRunsPanel.vue'

describe('BillingRunsPanel', () => {
  it('hides generation controls when billing.generate is absent', () => {
    const wrapper = mount(BillingRunsPanel, {
      props: {
        canRunGeneration: false,
        isSubmitting: false,
        runs: [],
      },
    })

    expect(wrapper.text()).toContain('can review billing run history but cannot trigger monthly or penalty runs')
    expect(wrapper.text()).not.toContain('Run monthly generation')
    expect(wrapper.text()).not.toContain('Run penalty evaluation')
    expect(wrapper.text()).toContain('Refresh data')
  })
})

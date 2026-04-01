import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import RuntimeEvaluationPanel from './RuntimeEvaluationPanel.vue'

describe('RuntimeEvaluationPanel', () => {
  it('renders backend-evaluated flags and experiment assignments', () => {
    const wrapper = mount(RuntimeEvaluationPanel, {
      props: {
        flagEvaluations: [
          {
            flag_id: 'flag_1',
            flag_key: 'ops-banner',
            label: 'Ops banner',
            status: 'active',
            enabled: true,
            reason: 'enabled',
            rollout_percent: 100,
            bucket_percent: 12.5,
          },
        ],
        experimentAssignments: [
          {
            experiment_id: 'experiment_1',
            experiment_key: 'ops-banner-layout',
            label: 'Ops banner layout',
            status: 'active',
            linked_flag_id: 'flag_1',
            linked_flag_enabled: true,
            assigned_variant: {
              id: 'variant_1',
              key: 'control',
              label: 'Control',
              allocation_percent: 50,
            },
            bucket_percent: 12.5,
          },
        ],
      },
    })

    expect(wrapper.text()).toContain('Current-user rollout decisions')
    expect(wrapper.text()).toContain('Ops banner')
    expect(wrapper.text()).toContain('Control')
  })
})

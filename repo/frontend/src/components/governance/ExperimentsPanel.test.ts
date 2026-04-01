import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import ExperimentsPanel from './ExperimentsPanel.vue'

describe('ExperimentsPanel', () => {
  it('emits experiment payloads with backend-backed variants', async () => {
    const wrapper = mount(ExperimentsPanel, {
      props: {
        canManageExperiments: true,
        experiments: [],
        featureFlags: [{ id: 'flag_1', flag_key: 'ops-banner', label: 'Ops banner', status: 'active', rollout_percent: 100, allowed_roles: ['administrator'], description: 'test', created_at: '2026-04-01 10:00:00' }],
        errorMessage: '',
        isSubmitting: false,
      },
    })

    await wrapper.get('input[name="experiment-key"]').setValue('ops-banner-layout')
    await wrapper.get('input[name="experiment-label"]').setValue('Operations Banner Layout')
    await wrapper.get('select[name="experiment-flag"]').setValue('flag_1')
    await wrapper.get('form').trigger('submit.prevent')

    expect(wrapper.emitted('createExperiment')?.[0]?.[0]).toEqual({
      experiment_key: 'ops-banner-layout',
      label: 'Operations Banner Layout',
      flag_id: 'flag_1',
      variants: [
        { key: 'control', label: 'Control', allocation_percent: 50 },
        { key: 'treatment', label: 'Treatment', allocation_percent: 50 },
      ],
    })
  })

  it('renders experiments in read-only mode when flags.manage is absent', () => {
    const wrapper = mount(ExperimentsPanel, {
      props: {
        canManageExperiments: false,
        experiments: [
          {
            id: 'experiment_1',
            experiment_key: 'ops-layout',
            label: 'Ops layout',
            status: 'active',
            flag_id: null,
            created_at: '2026-04-01T00:00:00Z',
            variants: [
              { id: 'variant_1', key: 'control', label: 'Control', allocation_percent: 50 },
            ],
          },
        ],
        featureFlags: [],
        errorMessage: '',
        isSubmitting: false,
      },
    })

    expect(wrapper.text()).toContain('can review experiments but cannot create new experiment definitions')
    expect(wrapper.find('input[name="experiment-key"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Ops layout')
  })
})

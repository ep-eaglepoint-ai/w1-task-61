import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import SystemStatusPanel from './SystemStatusPanel.vue'

describe('SystemStatusPanel', () => {
  it('renders healthy scaffold details', () => {
    const wrapper = mount(SystemStatusPanel, {
      props: {
        bootstrap: {
          app_name: 'LeaseOps',
          version: '0.1.0',
          environment: 'test',
          api_base_path: '/api/v1',
          docs: [],
          modules: [],
          runtime_policy: {
            env_files_allowed: false,
            development_configuration: 'direct_variables',
            frontend_ui_stack: ['tailwindcss', 'shadcn-style-components'],
            e2e_framework: 'playwright',
          },
        },
        health: {
          status: 'ok',
          service: 'LeaseOps',
          environment: 'test',
          version: '0.1.0',
          checks: {
            database: 'up',
            migrations_applied: 1,
          },
        },
        isLoading: false,
        errorMessage: '',
      },
    })

    expect(wrapper.text()).toContain('up')
    expect(wrapper.text()).toContain('/api/v1')
  })
})

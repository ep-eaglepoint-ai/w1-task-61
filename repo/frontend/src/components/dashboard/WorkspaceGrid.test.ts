import { createPinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import { moduleCatalog } from '@leaseops/shared'

import { createAppRouter } from '@/router'

import WorkspaceGrid from './WorkspaceGrid.vue'

describe('WorkspaceGrid', () => {
  it('renders each planned workspace module', () => {
    const wrapper = mount(WorkspaceGrid, {
      global: {
        plugins: [createPinia(), createAppRouter()],
      },
      props: {
        modules: moduleCatalog,
      },
    })

    expect(wrapper.text()).toContain('Warehouse Operations')
    expect(wrapper.text()).toContain('Audit And Monitoring')
    expect(wrapper.findAll('h2')).toHaveLength(moduleCatalog.length)
  })
})

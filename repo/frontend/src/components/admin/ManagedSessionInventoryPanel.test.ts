import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import ManagedSessionInventoryPanel from './ManagedSessionInventoryPanel.vue'

describe('ManagedSessionInventoryPanel', () => {
  it('shows cross-user session details and emits revocation requests', async () => {
    const wrapper = mount(ManagedSessionInventoryPanel, {
      props: {
        sessions: [
          {
            id: 'sess_1',
            user_id: 'user_1',
            username: 'warehouse.1',
            user_display_name: 'Warehouse User',
            user_roles: ['warehouse_clerk'],
            device_label: 'Scanner cart',
            is_current: false,
            last_activity_at: '2026-04-01T10:00:00Z',
            expires_at: '2026-04-01T18:00:00Z',
            revoked_at: null,
          },
        ],
      },
    })

    expect(wrapper.text()).toContain('Warehouse User')
    expect(wrapper.text()).toContain('warehouse.1')
    expect(wrapper.text()).toContain('Scanner cart')

    const revokeButton = wrapper.findAll('button').find((button) => button.text().includes('Revoke device'))
    expect(revokeButton).toBeTruthy()
    await revokeButton!.trigger('click')

    expect(wrapper.emitted('revoke')?.[0]).toEqual(['sess_1'])
  })
})

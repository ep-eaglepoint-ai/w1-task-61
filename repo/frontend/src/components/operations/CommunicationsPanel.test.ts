import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import CommunicationsPanel from './CommunicationsPanel.vue'

describe('CommunicationsPanel', () => {
  it('emits expanded announcement targeting with windows', async () => {
    const wrapper = mount(CommunicationsPanel, {
      props: {
        announcements: [],
        campaigns: [],
        tags: [{ id: 'tag_1', name: 'high-priority', created_at: '2026-04-01 09:00:00' }],
        personas: [{ id: 'persona_1', name: 'Dispatch Coordinator', description: 'Handles escalations.', created_at: '2026-04-01 09:00:00' }],
        errorMessage: '',
        isSubmitting: false,
        canManageTargeting: true,
        canPublish: true,
      },
    })

    await wrapper.get('input[name="announcement-title"]').setValue('Night shift reminder')
    await wrapper.get('textarea[name="announcement-body"]').setValue('Close same-day transfers by 4pm.')
    await wrapper.get('input[name="announcement-tag"]').setValue(true)
    await wrapper.get('input[name="announcement-persona"]').setValue(true)
    await wrapper.get('input[name="announcement-start"]').setValue('2026-04-01T10:00')
    await wrapper.get('input[name="announcement-end"]').setValue('2026-04-02T10:00')
    await wrapper.findAll('form')[2]!.trigger('submit.prevent')

    const payload = wrapper.emitted('createAnnouncement')?.[0]?.[0] as {
      title: string
      target_roles: string[]
      target_tag_ids: string[]
      target_persona_ids: string[]
      starts_at?: string
      ends_at?: string
    }
    expect(payload).toMatchObject({
      title: 'Night shift reminder',
      target_roles: ['customer_service_agent'],
      target_tag_ids: ['tag_1'],
      target_persona_ids: ['persona_1'],
    })
    expect(payload.starts_at).toBe(new Date('2026-04-01T10:00').toISOString())
    expect(payload.ends_at).toBe(new Date('2026-04-02T10:00').toISOString())
  })
})

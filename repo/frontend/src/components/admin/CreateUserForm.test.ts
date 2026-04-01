import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import CreateUserForm from './CreateUserForm.vue'

describe('CreateUserForm', () => {
  it('blocks submission when the temporary password fails policy', async () => {
    const wrapper = mount(CreateUserForm)

    await wrapper.get('input[name="new-username"]').setValue('user.one')
    await wrapper.get('input[name="new-display-name"]').setValue('User One')
    await wrapper.get('input[name="new-email"]').setValue('user.one@leaseops.local')
    await wrapper.get('input[name="new-password"]').setValue('weakpass')

    expect(wrapper.text()).toContain('Temporary password must be at least 12 characters.')
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined()
    await wrapper.get('form').trigger('submit.prevent')
    expect(wrapper.emitted('submit')).toBeUndefined()
  })
})

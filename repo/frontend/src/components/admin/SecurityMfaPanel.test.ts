import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import SecurityMfaPanel from './SecurityMfaPanel.vue'

describe('SecurityMfaPanel', () => {
  it('emits account-level MFA enrollment completion', async () => {
    const wrapper = mount(SecurityMfaPanel, {
      props: {
        currentUser: {
          id: 'user_1',
          username: 'admin',
          display_name: 'Admin User',
          require_mfa: true,
          mfa_enrolled: false,
          roles: ['administrator'],
          permissions: ['users.manage'],
        },
        errorMessage: '',
        isSetupOpen: true,
        recoveryCodes: ['CODE-1', 'CODE-2'],
        secretBase32: 'BASE32SECRET',
      },
    })

    await wrapper.get('input[name="mfa-security-code"]').setValue('123456')
    await wrapper.get('form').trigger('submit.prevent')

    expect(wrapper.emitted('completeEnrollment')?.[0]).toEqual(['123456'])
    expect(wrapper.text()).toContain('BASE32SECRET')
  })
})

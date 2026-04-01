import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import DirectBillForm from './DirectBillForm.vue'

describe('DirectBillForm', () => {
  it('emits initial bill payloads with linked orders', async () => {
    const wrapper = mount(DirectBillForm, {
      props: {
        customers: [{ id: 'customer_1', customer_number: 'CUS-1', display_name: 'Harbor Facilities', company_name: null, email_masked: null, phone_masked: null, notes: null, created_at: '2026-04-01 00:00:00' }],
        orders: [{ id: 'order_1', order_number: 'ORD-1', customer_id: 'customer_1', customer_name: 'Harbor Facilities', status: 'fulfilled', payment_status: 'paid', scheduled_start_at: '2026-04-01T00:00:00.000Z', scheduled_end_at: '2026-04-02T00:00:00.000Z', total_minor: 19440, currency: 'USD', latest_ticket_status: null, created_at: '2026-04-01T00:00:00.000Z' }],
        errorMessage: '',
        isSubmitting: false,
      },
    })

    await wrapper.get('select[name="direct-bill-customer"]').setValue('customer_1')
    await wrapper.get('input[name="direct-bill-amount"]').setValue('19440')
    await wrapper.get('select[name="direct-bill-order"]').setValue('order_1')
    await wrapper.get('textarea[name="direct-bill-description"]').setValue('Initial rental charge')
    await wrapper.get('form').trigger('submit.prevent')

    expect(wrapper.emitted('submit')?.[0]?.[0]).toMatchObject({
      customer_id: 'customer_1',
      order_id: 'order_1',
      bill_type: 'initial',
      amount_minor: 19440,
      description: 'Initial rental charge',
    })
  })
})

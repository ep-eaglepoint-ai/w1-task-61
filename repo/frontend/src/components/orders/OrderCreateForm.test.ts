import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import OrderCreateForm from './OrderCreateForm.vue'

describe('OrderCreateForm', () => {
  it('blocks submission when the scheduled end is not later than the start', async () => {
    const wrapper = mount(OrderCreateForm, {
      props: {
        customers: [{ id: 'customer_1', customer_number: 'CUS-1', display_name: 'Harbor Facilities', company_name: null, email_masked: null, phone_masked: null, notes: null, created_at: '2026-04-01T00:00:00Z' }],
        items: [{ id: 'item_1', sku: 'SKU-1', name: 'Portable AC', tracking_mode: 'standard', unit_of_measure: 'ea' }],
        balances: [{ warehouse_id: 'warehouse_1', warehouse_name: 'Main', zone_id: 'zone_1', zone_name: 'Zone A', bin_id: 'bin_1', bin_name: 'A01', item_id: 'item_1', item_name: 'Portable AC', sku: 'SKU-1', key: 'item_1:bin_1:in_stock:default', status: 'in_stock', tracking_key: 'default', quantity: 4 }],
        errorMessage: '',
        isSubmitting: false,
      },
    })

    await wrapper.get('select[name="order-customer"]').setValue('customer_1')
    await wrapper.get('select[name="order-item"]').setValue('item_1')
    await wrapper.get('input[name="order-start"]').setValue('2026-04-02T10:00')
    await wrapper.get('input[name="order-end"]').setValue('2026-04-02T09:00')

    expect(wrapper.text()).toContain('Scheduled end must be later than the scheduled start.')
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined()
    await wrapper.get('form').trigger('submit.prevent')
    expect(wrapper.emitted('submit')).toBeUndefined()
  })
})

import type { OrderDetail } from '@leaseops/shared'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import OrderDetailPanel from './OrderDetailPanel.vue'

const baseDetail: OrderDetail = {
  id: 'order_1',
  order_number: 'ORD-1',
  customer: {
    id: 'customer_1',
    customer_number: 'CUS-1',
    display_name: 'Alex Morgan',
    company_name: null,
    email_masked: 'al***@customer.local',
    phone_masked: '***-***-0100',
    notes: null,
    created_at: '2026-04-01T00:00:00Z',
  },
  status: 'paid',
  payment_status: 'paid',
  scheduled_start_at: '2026-04-03T09:00:00Z',
  scheduled_end_at: '2026-04-10T09:00:00Z',
  notes: null,
  currency: 'USD',
  pricing_snapshot: {
    id: 'pricing_1',
    subtotal_minor: 10000,
    tax_minor: 800,
    total_minor: 10800,
    currency: 'USD',
    lines: [
      {
        item_id: 'item_1',
        item_name: 'Portable Air Conditioner',
        quantity: 1,
        unit_rate_minor: 5000,
        rental_days: 2,
        line_total_minor: 10000,
      },
    ],
    policy: {
      tax_rate_percent: 8,
      reschedule_cutoff_hours: 24,
      cancellation_free_window_minutes: 15,
      cancellation_fee_percent: 10,
      cancellation_fee_cap_minor: 5000,
    },
    created_at: '2026-04-01T00:00:00Z',
  },
  ticket: null,
  timeline: [],
  refunds: [],
  created_at: '2026-04-01T00:00:00Z',
}

describe('OrderDetailPanel', () => {
  it('emits reveal requests and renders revealed contact data', async () => {
    const wrapper = mount(OrderDetailPanel, {
      props: {
        actionResult: null,
        actionState: 'idle',
        detail: baseDetail,
        errorMessage: '',
        permissions: {
          canEdit: true,
          canReschedule: true,
          canCancel: true,
          canRefund: true,
          canFulfill: true,
          canRevealContact: true,
        },
        pricingPreview: null,
        revealedContact: {
          customer_id: 'customer_1',
          email: 'alex@customer.local',
          phone: '+1-555-000-0100',
        },
      },
    })

    const revealReason = wrapper.get('textarea[name="reveal-reason"]')
    await revealReason.setValue('Customer requested urgent coordination')
    await revealReason.element.closest('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))

    expect(wrapper.emitted('revealContact')?.[0]).toEqual(['order_1', 'Customer requested urgent coordination'])
    expect(wrapper.text()).toContain('alex@customer.local')
    expect(wrapper.text()).toContain('+1-555-000-0100')
  })
})

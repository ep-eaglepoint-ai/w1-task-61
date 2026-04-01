import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import PaymentPostingPanel from './PaymentPostingPanel.vue'

describe('PaymentPostingPanel', () => {
  it('requires payment references and transaction ids before posting', async () => {
    const wrapper = mount(PaymentPostingPanel, {
      props: {
        bills: [
          {
            id: 'bill_1',
            bill_number: 'BIL-1',
            customer_id: 'customer_1',
            customer_name: 'Harbor Facilities',
            order_id: null,
            order_number: null,
            bill_type: 'supplemental',
            status: 'issued',
            due_at: '2026-04-08T00:00:00.000Z',
            total_minor: 2500,
            balance_minor: 2500,
            currency: 'USD',
            invoice_number: null,
            receipt_number: null,
            created_at: '2026-04-01T00:00:00.000Z',
          },
        ],
        errorMessage: '',
        isSubmitting: false,
        postings: [],
      },
    })

    await wrapper.get('select[name="payment-bill"]').setValue('bill_1')
    expect(wrapper.text()).toContain('Payment reference is required.')
    expect(wrapper.get('form button[type="submit"]').attributes('disabled')).toBeDefined()

    await wrapper.get('select[name="wechat-bill"]').setValue('bill_1')
    expect(wrapper.text()).toContain('WeChat payment reference is required.')
    await wrapper.get('input[name="wechat-reference"]').setValue('WX-REF-1')
    expect(wrapper.text()).toContain('WeChat transaction ID is required.')
  })

  it('surfaces receipt issuance status in recent payment postings', () => {
    const wrapper = mount(PaymentPostingPanel, {
      props: {
        bills: [],
        errorMessage: '',
        isSubmitting: false,
        postings: [
          {
            id: 'posting_1',
            customer_id: 'customer_1',
            customer_name: 'Harbor Facilities',
            payment_method: 'cash',
            source: 'offline',
            payment_reference: 'CASH-20260401-001',
            amount_minor: 2500,
            currency: 'USD',
            status: 'allocated',
            posted_at: '2026-04-01T10:00:00.000Z',
            receipt_number: 'RCP-20260401-001',
            created_at: '2026-04-01T10:00:01.000Z',
            allocations: [{ id: 1, bill_id: 'bill_1', bill_number: 'BIL-1', allocated_minor: 2500 }],
          },
          {
            id: 'posting_2',
            customer_id: 'customer_2',
            customer_name: 'North Dock',
            payment_method: 'wechat',
            source: 'wechat_notification',
            payment_reference: 'WX-20260401-888',
            amount_minor: 3800,
            currency: 'USD',
            status: 'posted',
            posted_at: '2026-04-01T11:00:00.000Z',
            receipt_number: null,
            created_at: '2026-04-01T11:00:01.000Z',
            allocations: [],
          },
        ],
      },
    })

    expect(wrapper.text()).toContain('Receipt RCP-20260401-001')
    expect(wrapper.text()).toContain('Receipt pending issuance')
  })
})

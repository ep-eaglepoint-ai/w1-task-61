import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import BillsPanel from './BillsPanel.vue'

describe('BillsPanel', () => {
  it('filters the visible bill list by status and search text', async () => {
    const wrapper = mount(BillsPanel, {
      props: {
        bills: [
          { id: 'bill_1', bill_number: 'INI-001', customer_id: 'customer_1', customer_name: 'Harbor Facilities', order_id: 'order_1', order_number: 'ORD-1', bill_type: 'initial', status: 'generated', due_at: '2026-04-08T00:00:00.000Z', total_minor: 19440, balance_minor: 19440, currency: 'USD', invoice_number: null, receipt_number: null, created_at: '2026-04-01T00:00:00.000Z' },
          { id: 'bill_2', bill_number: 'SUP-002', customer_id: 'customer_2', customer_name: 'North Dock', order_id: null, order_number: null, bill_type: 'supplemental', status: 'issued', due_at: '2026-04-09T00:00:00.000Z', total_minor: 2500, balance_minor: 2500, currency: 'USD', invoice_number: 'INV-002', receipt_number: 'RCP-002', created_at: '2026-04-02T00:00:00.000Z' },
        ],
        selectedBillId: '',
      },
    })

    await wrapper.get('select[name="bill-filter-status"]').setValue('generated')
    await wrapper.get('input[name="bill-filter-search"]').setValue('Harbor')

    expect(wrapper.text()).toContain('INI-001')
    expect(wrapper.text()).not.toContain('SUP-002')

    await wrapper.get('select[name="bill-filter-status"]').setValue('issued')
    await wrapper.get('input[name="bill-filter-search"]').setValue('North')

    expect(wrapper.text()).toContain('Invoice INV-002')
    expect(wrapper.text()).toContain('Receipt RCP-002')
  })
})

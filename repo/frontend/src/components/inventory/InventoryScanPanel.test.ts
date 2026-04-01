import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import InventoryScanPanel from './InventoryScanPanel.vue'

describe('InventoryScanPanel', () => {
  it('emits scan requests and allows applying matched items', async () => {
    const wrapper = mount(InventoryScanPanel, {
      props: {
        errorMessage: '',
        isResolving: false,
        result: {
          result: 'ambiguous',
          parsed_kind: 'barcode',
          normalized_scan: 'AMB-LEASE-01',
          message: 'Scan AMB-LEASE-01 matches multiple inventory items.',
          matches: [
            { item_id: 'item_portable_ac', sku: 'RENT-AC-01', item_name: 'Portable Air Conditioner', tracking_mode: 'standard', unit_of_measure: 'ea', matched_by: 'barcode', matched_value: 'AMB-LEASE-01' },
          ],
        },
      },
    })

    await wrapper.get('input[name="inventory-scan-input"]').setValue('SKU:RENT-AC-01')
    await wrapper.get('form').trigger('submit.prevent')
    await wrapper.get('button[type="button"]').trigger('click')

    expect(wrapper.emitted('scan')?.[0]?.[0]).toBe('SKU:RENT-AC-01')
    expect(wrapper.emitted('apply')?.[0]?.[0]).toBe('item_portable_ac')
  })
})

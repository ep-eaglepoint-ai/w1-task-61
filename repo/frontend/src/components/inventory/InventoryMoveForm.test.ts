import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import InventoryMoveForm from './InventoryMoveForm.vue'

describe('InventoryMoveForm', () => {
  it('renders the insufficient-stock message returned by the backend', () => {
    const wrapper = mount(InventoryMoveForm, {
      props: {
        items: [
          { id: 'item_portable_ac', sku: 'RENT-AC-01', name: 'Portable Air Conditioner', tracking_mode: 'standard', unit_of_measure: 'ea' },
        ],
        locations: [
          {
            id: 'warehouse_1',
            code: 'WH1',
            name: 'Main warehouse',
            zones: [
              {
                id: 'zone_1',
                code: 'Z1',
                name: 'Zone 1',
                bins: [
                  { id: 'bin_a01', code: 'A01', name: 'A01' },
                  { id: 'bin_b01', code: 'B01', name: 'B01' },
                ],
              },
            ],
          },
        ],
        errorMessage: 'Inventory move would make the source balance negative.',
      },
    })

    expect(wrapper.text()).toContain('Inventory move would make the source balance negative.')
  })
})

import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import InventoryHistoryPanel from './InventoryHistoryPanel.vue'

describe('InventoryHistoryPanel', () => {
  it('renders snapshot detail and point-in-time balances', () => {
    const wrapper = mount(InventoryHistoryPanel, {
      props: {
        errorMessage: '',
        isLoadingPointInTime: false,
        isLoadingSnapshot: false,
        pointInTimeBalances: [
          {
            item_id: 'item_portable_ac',
            item_name: 'Portable Air Conditioner',
            sku: 'RENT-AC-01',
            warehouse_id: 'warehouse_1',
            warehouse_name: 'Main Warehouse',
            zone_id: 'zone_1',
            zone_name: 'Zone A',
            bin_id: 'bin_a01',
            bin_name: 'A01',
            status: 'issued',
            tracking_key: 'default',
            quantity: 2,
            as_of: '2026-04-01T10:00:00.000Z',
          },
        ],
        recentMovements: [
          {
            id: 'movement_1',
            item_id: 'item_portable_ac',
            item_name: 'Portable Air Conditioner',
            sku: 'RENT-AC-01',
            quantity: 1,
            tracking_key: 'default',
            from_bin_id: 'bin_a01',
            from_bin_name: 'A01',
            from_status: 'in_stock',
            to_bin_id: 'bin_a01',
            to_bin_name: 'A01',
            to_status: 'issued',
            reason_code: 'ISSUE',
            reference_type: 'order',
            reference_id: 'order_1',
            performed_by: 'user_1',
            performed_at: '2026-04-01T09:00:00Z',
          },
        ],
        selectedSnapshotId: 'snapshot_1',
        snapshotDetail: {
          id: 'snapshot_1',
          created_at: '2026-04-01T08:30:00Z',
          created_by: 'user_1',
          line_count: 1,
          lines: [
            {
              item_id: 'item_portable_ac',
              item_name: 'Portable Air Conditioner',
              sku: 'RENT-AC-01',
              warehouse_id: 'warehouse_1',
              warehouse_name: 'Main Warehouse',
              zone_id: 'zone_1',
              zone_name: 'Zone A',
              bin_id: 'bin_a01',
              bin_name: 'A01',
              status: 'issued',
              tracking_key: 'default',
              quantity: 1,
            },
          ],
        },
        snapshots: [
          {
            id: 'snapshot_1',
            created_at: '2026-04-01T08:30:00Z',
            created_by: 'user_1',
            line_count: 1,
          },
        ],
      },
    })

    expect(wrapper.text()).toContain('Historical freeze points')
    expect(wrapper.text()).toContain('Replay balances for an audit timestamp')
    expect(wrapper.text()).toContain('Portable Air Conditioner')
  })
})

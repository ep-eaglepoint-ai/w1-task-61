import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import DataCleansingPanel from './DataCleansingPanel.vue'

describe('DataCleansingPanel', () => {
  it('emits mapping-profile-backed cleansing imports and renders quality detail', async () => {
    const wrapper = mount(DataCleansingPanel, {
      props: {
        cleansingRuns: [
          {
            id: 'run_1',
            label: 'Batch 1',
            mapping_profile_id: 'profile_1',
            mapping_profile_name: 'NOAA import (imperial)',
            source_timezone: 'America/Chicago',
            status: 'completed_with_errors',
            row_count: 2,
            valid_count: 1,
            invalid_count: 1,
            created_at: '2026-04-01 12:00:00',
          },
        ],
        environmentRecords: [
          {
            id: 1,
            run_id: 'run_1',
            warehouse_name: 'Overflow Warehouse',
            source_recorded_at: '2026-04-01T11:00:00',
            recorded_at: '2026-04-01 16:00:00',
            temperature_c: 31.11,
            humidity_pct: null,
            wind_speed_mps: null,
            precipitation_mm: 0,
            quality_tags: ['missing_required', 'missing_filled'],
            row_status: 'invalid',
            quality_details: [{ code: 'missing_required', severity: 'error', field: 'humidity_pct', message: 'Missing value for humidity pct.' }],
          },
        ],
        errorMessage: '',
        isSubmitting: false,
        mappingProfiles: [
          {
            id: 'profile_1',
            name: 'NOAA import (imperial)',
            source_timezone: 'America/Chicago',
            temperature_unit: 'f',
            wind_speed_unit: 'mph',
            precipitation_unit: 'in',
            missing_value_strategy: 'fill_zero_precipitation',
            field_mapping: {
              warehouse_name: 'site_name',
              recorded_at: 'observed_local',
              temperature: 'temp_f',
              humidity_pct: 'humidity_pct',
              wind_speed: 'wind_mph',
              precipitation: 'rain_in',
            },
            created_at: '2026-04-01 09:00:00',
          },
        ],
      },
    })

    await wrapper.get('select[name="cleansing-mapping-profile"]').setValue('profile_1')
    await wrapper.findAll('form')[1]!.trigger('submit.prevent')

    expect(wrapper.text()).toContain('missing_required')
    expect(wrapper.emitted('runImport')?.[0]?.[0]).toMatchObject({
      label: 'Warehouse climate batch',
      mapping_profile_id: 'profile_1',
    })
  })
})

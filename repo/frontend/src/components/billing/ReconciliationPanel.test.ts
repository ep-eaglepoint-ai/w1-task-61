import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import ReconciliationPanel from './ReconciliationPanel.vue'

describe('ReconciliationPanel', () => {
  it('parses a local statement file before emitting structured import rows', async () => {
    const wrapper = mount(ReconciliationPanel, {
      props: {
        errorMessage: '',
        fundLedgerEntries: [],
        isSubmitting: false,
        reconciliationRuns: [],
        selectedRun: null,
        statementImports: [],
      },
    })

    const file = new File([
      JSON.stringify([
        {
          payment_reference: 'WX-123',
          amount_minor: 2500,
          currency: 'USD',
          posted_at: '2026-04-01T10:00:00Z',
          raw_description: 'Imported from file',
        },
      ]),
    ], 'wechat-statement.json', { type: 'application/json' })

    Object.defineProperty(file, 'text', {
      configurable: true,
      value: async () => JSON.stringify([
        {
          payment_reference: 'WX-123',
          amount_minor: 2500,
          currency: 'USD',
          posted_at: '2026-04-01T10:00:00Z',
          raw_description: 'Imported from file',
        },
      ]),
    })

    const input = wrapper.get('input[name="statement-file"]').element as HTMLInputElement

    Object.defineProperty(input, 'files', {
      configurable: true,
      value: {
        0: file,
        length: 1,
        item: () => file,
      },
    })

    input.dispatchEvent(new Event('change'))
    await flushPromises()

    expect(wrapper.text()).toContain('Loaded file: wechat-statement.json')
    await wrapper.get('form').trigger('submit.prevent')

    expect(wrapper.emitted('importStatement')?.[0]?.[0]).toMatchObject({
      rows: [
        {
          payment_reference: 'WX-123',
          amount_minor: 2500,
          currency: 'USD',
          posted_at: '2026-04-01T10:00:00Z',
          raw_description: 'Imported from file',
        },
      ],
    })
  })
})

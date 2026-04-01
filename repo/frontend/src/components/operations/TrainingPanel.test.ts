import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import TrainingPanel from './TrainingPanel.vue'

describe('TrainingPanel', () => {
  it('renders read-only training content when training.manage is absent', () => {
    const wrapper = mount(TrainingPanel, {
      props: {
        canManageTraining: false,
        questions: [
          {
            id: 'question_1',
            category: 'billing',
            prompt: 'When does a bill become overdue?',
            answer: 'After the due date and grace period elapse.',
            status: 'active',
            created_at: '2026-04-01T00:00:00Z',
          },
        ],
        papers: [
          {
            id: 'paper_1',
            title: 'Billing Basics',
            status: 'published',
            target_roles: ['billing_specialist'],
            question_count: 1,
            created_at: '2026-04-01T00:00:00Z',
          },
        ],
        errorMessage: '',
        isSubmitting: false,
      },
    })

    expect(wrapper.text()).toContain('can review training content but cannot add questions or publish papers')
    expect(wrapper.find('textarea[name="question-prompt"]').exists()).toBe(false)
    expect(wrapper.find('input[name="paper-title"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Billing Basics')
  })
})

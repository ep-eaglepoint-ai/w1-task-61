<script setup lang="ts">
import type { AppRole, QuestionSummary, TestPaperSummary } from '@leaseops/shared'
import { reactive } from 'vue'

import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'

const props = defineProps<{
  canManageTraining: boolean
  questions: QuestionSummary[]
  papers: TestPaperSummary[]
  errorMessage: string
  isSubmitting: boolean
}>()

const emit = defineEmits<{
  createQuestion: [payload: { category: string; prompt: string; answer: string }]
  createPaper: [payload: { title: string; target_roles: AppRole[]; question_ids: string[] }]
}>()

const question = reactive({ category: 'billing', prompt: '', answer: '' })
const paper = reactive({ title: '', target_role: 'billing_specialist' as AppRole, question_id: '' })

function submitQuestion() {
  emit('createQuestion', { category: question.category, prompt: question.prompt, answer: question.answer })
}

function submitPaper() {
  emit('createPaper', { title: paper.title, target_roles: [paper.target_role], question_ids: paper.question_id ? [paper.question_id] : [] })
}
</script>

<template>
  <section class="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
    <Card class="p-6 md:p-7">
      <div class="space-y-4">
        <div>
          <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Question bank</p>
          <h3 class="mt-2 text-2xl">Curate reusable training questions</h3>
        </div>
        <form v-if="canManageTraining" class="grid gap-3" @submit.prevent="submitQuestion">
          <input v-model="question.category" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="question-category" placeholder="billing" type="text" />
          <textarea v-model="question.prompt" class="min-h-20 rounded-[22px] border border-[color:var(--outline)] bg-white px-4 py-3 outline-none transition focus:border-[color:var(--primary)]" name="question-prompt" placeholder="What must happen before a generated bill becomes overdue?" />
          <textarea v-model="question.answer" class="min-h-20 rounded-[22px] border border-[color:var(--outline)] bg-white px-4 py-3 outline-none transition focus:border-[color:var(--primary)]" name="question-answer" placeholder="The due date plus the grace period must elapse…" />
          <Button :disabled="isSubmitting" type="submit">Add question</Button>
        </form>
        <p v-else class="rounded-[22px] border border-dashed border-[color:var(--outline)] bg-[rgba(243,235,222,0.24)] px-4 py-4 text-sm text-[color:var(--foreground-soft)]">
          Your account can review training content but cannot add questions or publish papers.
        </p>
        <div class="max-h-[260px] space-y-2 overflow-y-auto pr-1">
          <article v-for="item in questions" :key="item.id" class="rounded-[18px] border border-[color:var(--outline)] bg-white/82 px-3 py-2 text-sm text-[color:var(--foreground-soft)]">
            <p class="font-semibold text-[color:var(--foreground)]">{{ item.category }} · {{ item.prompt }}</p>
            <p class="mt-1">{{ item.answer }}</p>
          </article>
        </div>
      </div>
    </Card>

    <Card class="p-6 md:p-7">
      <div class="space-y-4">
        <div>
          <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Test papers</p>
          <h3 class="mt-2 text-2xl">Publish role-targeted learning packs</h3>
        </div>
        <form v-if="canManageTraining" class="grid gap-3" @submit.prevent="submitPaper">
          <input v-model="paper.title" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="paper-title" placeholder="Month-End Billing Basics" type="text" />
          <select v-model="paper.target_role" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="paper-role">
            <option value="billing_specialist">Billing Specialist</option>
            <option value="customer_service_agent">Customer Service Agent</option>
            <option value="warehouse_clerk">Warehouse Clerk</option>
            <option value="operations_manager">Operations Manager</option>
          </select>
          <select v-model="paper.question_id" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="paper-question">
            <option value="">Select a question</option>
            <option v-for="item in questions" :key="item.id" :value="item.id">{{ item.prompt }}</option>
          </select>
          <Button :disabled="isSubmitting" type="submit" variant="secondary">Publish paper</Button>
        </form>
        <div class="max-h-[260px] space-y-2 overflow-y-auto pr-1">
          <article v-for="item in papers" :key="item.id" class="rounded-[18px] border border-[color:var(--outline)] bg-white/82 px-3 py-2 text-sm text-[color:var(--foreground-soft)]">
            <p class="font-semibold text-[color:var(--foreground)]">{{ item.title }}</p>
            <p class="mt-1">{{ item.question_count }} question(s) · {{ item.status }}</p>
          </article>
        </div>
        <p v-if="errorMessage" class="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#8a3a2a]">{{ errorMessage }}</p>
      </div>
    </Card>
  </section>
</template>

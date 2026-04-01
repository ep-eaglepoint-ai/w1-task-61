<script setup lang="ts">
import { reactive } from 'vue'

import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'

const props = defineProps<{
  errorMessage: string
  isSubmitting: boolean
}>()

const emit = defineEmits<{
  submit: [payload: { display_name: string; company_name?: string; email?: string; phone?: string; notes?: string }]
}>()

const form = reactive({
  display_name: '',
  company_name: '',
  email: '',
  phone: '',
  notes: '',
})

function handleSubmit() {
  emit('submit', {
    display_name: form.display_name,
    company_name: form.company_name || undefined,
    email: form.email || undefined,
    phone: form.phone || undefined,
    notes: form.notes || undefined,
  })
}
</script>

<template>
  <Card class="p-6 md:p-7">
    <div class="space-y-5">
      <div class="space-y-2">
        <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Customer intake</p>
        <div>
          <h3 class="text-2xl">Create customer</h3>
          <p class="mt-2 text-sm leading-6 text-[color:var(--foreground-soft)]">
            Contact fields are masked in workspace reads and encrypted before persistence.
          </p>
        </div>
      </div>

      <form class="grid gap-4" @submit.prevent="handleSubmit">
        <label class="grid gap-2 text-sm">
          <span class="font-medium text-[color:var(--foreground)]">Display name</span>
          <input v-model="form.display_name" class="h-12 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4 outline-none transition focus:border-[color:var(--primary)]" name="customer-display-name" placeholder="Alex Morgan" required type="text" />
        </label>

        <label class="grid gap-2 text-sm">
          <span class="font-medium text-[color:var(--foreground)]">Company name</span>
          <input v-model="form.company_name" class="h-12 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4 outline-none transition focus:border-[color:var(--primary)]" name="customer-company-name" placeholder="North Pier Events" type="text" />
        </label>

        <div class="grid gap-4 md:grid-cols-2">
          <label class="grid gap-2 text-sm">
            <span class="font-medium text-[color:var(--foreground)]">Email</span>
            <input v-model="form.email" class="h-12 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4 outline-none transition focus:border-[color:var(--primary)]" name="customer-email" placeholder="alex@customer.local" type="email" />
          </label>

          <label class="grid gap-2 text-sm">
            <span class="font-medium text-[color:var(--foreground)]">Phone</span>
            <input v-model="form.phone" class="h-12 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4 outline-none transition focus:border-[color:var(--primary)]" name="customer-phone" placeholder="555-0100" type="tel" />
          </label>
        </div>

        <label class="grid gap-2 text-sm">
          <span class="font-medium text-[color:var(--foreground)]">Notes</span>
          <textarea v-model="form.notes" class="min-h-24 rounded-[24px] border border-[color:var(--outline)] bg-white/90 px-4 py-3 outline-none transition focus:border-[color:var(--primary)]" name="customer-notes" placeholder="Preferred morning pickup window" />
        </label>

        <p v-if="props.errorMessage" class="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#8a3a2a]">
          {{ props.errorMessage }}
        </p>

        <Button class="w-full" type="submit">
          {{ props.isSubmitting ? 'Saving customer...' : 'Create customer' }}
        </Button>
      </form>
    </div>
  </Card>
</template>

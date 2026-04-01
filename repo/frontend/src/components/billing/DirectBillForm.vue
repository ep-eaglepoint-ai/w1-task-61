<script setup lang="ts">
import type { BillCreatePayload, CustomerSummary, OrderSummary } from '@leaseops/shared'
import { computed, reactive, watch } from 'vue'

import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'

const props = defineProps<{
  customers: CustomerSummary[]
  orders: OrderSummary[]
  errorMessage: string
  isSubmitting: boolean
}>()

const emit = defineEmits<{
  submit: [payload: BillCreatePayload]
}>()

function defaultDueAt(): string {
  const date = new Date()
  date.setUTCDate(date.getUTCDate() + 7)
  return date.toISOString().slice(0, 16)
}

const form = reactive({
  customer_id: '',
  order_id: '',
  bill_type: 'initial' as BillCreatePayload['bill_type'],
  amount_minor: '',
  due_at: defaultDueAt(),
  description: '',
  localError: '',
})

const customerOrders = computed(() => props.orders.filter((order) => !form.customer_id || order.customer_id === form.customer_id))

watch(() => form.customer_id, () => {
  if (!customerOrders.value.some((order) => order.id === form.order_id)) {
    form.order_id = customerOrders.value[0]?.id ?? ''
  }
})

watch(() => form.bill_type, (billType) => {
  if (billType === 'supplemental') {
    return
  }

  if (!form.order_id) {
    form.order_id = customerOrders.value[0]?.id ?? ''
  }
})

function submit() {
  form.localError = ''

  if (form.bill_type === 'initial' && !form.order_id) {
    form.localError = 'Initial bills should be linked to an order.'
    return
  }

  emit('submit', {
    customer_id: form.customer_id,
    order_id: form.order_id || undefined,
    bill_type: form.bill_type,
    amount_minor: Number(form.amount_minor),
    due_at: new Date(form.due_at).toISOString(),
    description: form.description,
  })
}
</script>

<template>
  <Card class="p-6 md:p-7">
    <div class="space-y-4">
      <div>
        <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Direct bills</p>
        <h3 class="mt-2 text-2xl">Create initial or supplemental bills</h3>
        <p class="mt-2 text-sm text-[color:var(--foreground-soft)]">Use initial bills for first-time charges tied to a rental order and supplemental bills for post-order add-ons or corrections.</p>
      </div>

      <form class="grid gap-3" @submit.prevent="submit">
        <select v-model="form.customer_id" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="direct-bill-customer" required>
          <option value="">Select customer</option>
          <option v-for="customer in customers" :key="customer.id" :value="customer.id">{{ customer.display_name }}</option>
        </select>

        <div class="grid gap-3 md:grid-cols-2">
          <select v-model="form.bill_type" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="direct-bill-type">
            <option value="initial">Initial bill</option>
            <option value="supplemental">Supplemental bill</option>
          </select>
          <input v-model="form.amount_minor" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" min="1" name="direct-bill-amount" placeholder="Amount in cents" required type="number" />
        </div>

        <select v-model="form.order_id" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="direct-bill-order">
          <option value="">{{ form.bill_type === 'supplemental' ? 'No linked order' : 'Select linked order' }}</option>
          <option v-for="order in customerOrders" :key="order.id" :value="order.id">{{ order.order_number }} · {{ order.status }}</option>
        </select>

        <input v-model="form.due_at" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="direct-bill-due-at" required type="datetime-local" />
        <textarea v-model="form.description" class="min-h-24 rounded-[22px] border border-[color:var(--outline)] bg-white px-4 py-3 outline-none transition focus:border-[color:var(--primary)]" name="direct-bill-description" placeholder="Installation support, delivery surcharge, or initial rental charge" required />

        <p v-if="form.localError || errorMessage" class="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#8a3a2a]">{{ form.localError || errorMessage }}</p>

        <Button :disabled="isSubmitting" type="submit" variant="secondary">{{ isSubmitting ? 'Creating bill…' : 'Create bill' }}</Button>
      </form>
    </div>
  </Card>
</template>

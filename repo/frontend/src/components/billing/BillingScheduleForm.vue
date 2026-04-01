<script setup lang="ts">
import type { BillingScheduleSummary, CustomerSummary, OrderSummary } from '@leaseops/shared'
import { computed, reactive, watch } from 'vue'

import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'

const props = defineProps<{
  customers: CustomerSummary[]
  orders: OrderSummary[]
  schedules: BillingScheduleSummary[]
  errorMessage: string
  isSubmitting: boolean
}>()

const emit = defineEmits<{
  submit: [payload: {
    customer_id: string
    order_id: string
    schedule_type: 'monthly' | 'one_time'
    next_generation_at: string
    amount_minor?: number
    notes?: string
    billing_terms: {
      due_in_days: number
      grace_period_days: number
      late_fee_rate_bps: number
      late_fee_minimum_minor: number
    }
  }]
}>()

function createDefaultDate(): string {
  const date = new Date()
  date.setMinutes(0, 0, 0)
  date.setHours(0)
  date.setDate(1)
  date.setMonth(date.getMonth() + 1)
  return date.toISOString().slice(0, 16)
}

const form = reactive({
  order_id: '',
  customer_id: '',
  schedule_type: 'monthly' as 'monthly' | 'one_time',
  next_generation_at: createDefaultDate(),
  amount_minor: '',
  notes: '',
  due_in_days: 7,
  grace_period_days: 5,
  late_fee_rate_bps: 150,
  late_fee_minimum_minor: 500,
})

const eligibleOrders = computed(() => {
  const scheduledOrderIds = new Set(props.schedules.filter((schedule) => schedule.status === 'active').map((schedule) => schedule.order_id))
  return props.orders.filter((order) => ['paid', 'ticketed', 'fulfilled'].includes(order.status) && !scheduledOrderIds.has(order.id))
})

const selectedOrder = computed(() => eligibleOrders.value.find((order) => order.id === form.order_id) ?? null)

watch(selectedOrder, (order) => {
  if (!order) {
    form.customer_id = ''
    return
  }

  form.customer_id = order.customer_id
  form.amount_minor = `${order.total_minor}`
})

function handleSubmit() {
  emit('submit', {
    customer_id: form.customer_id,
    order_id: form.order_id,
    schedule_type: form.schedule_type,
    next_generation_at: new Date(form.next_generation_at).toISOString(),
    amount_minor: form.amount_minor ? Number(form.amount_minor) : undefined,
    notes: form.notes || undefined,
    billing_terms: {
      due_in_days: Number(form.due_in_days),
      grace_period_days: Number(form.grace_period_days),
      late_fee_rate_bps: Number(form.late_fee_rate_bps),
      late_fee_minimum_minor: Number(form.late_fee_minimum_minor),
    },
  })
}

function customerName(customerId: string): string {
  return props.customers.find((customer) => customer.id === customerId)?.display_name ?? 'Unknown customer'
}
</script>

<template>
  <Card class="p-6 md:p-7">
    <div class="space-y-5">
      <div>
        <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Schedule creation</p>
        <h3 class="mt-2 text-2xl">Create billing schedule</h3>
        <p class="mt-2 text-sm leading-6 text-[color:var(--foreground-soft)]">
          Only paid, ticketed, or fulfilled orders can be scheduled. Amounts default to the current order pricing snapshot total and stay explicit in the schedule.
        </p>
      </div>

      <div v-if="eligibleOrders.length === 0" class="rounded-[24px] border border-dashed border-[color:var(--outline)] bg-white/70 px-4 py-5 text-sm text-[color:var(--foreground-soft)]">
        No eligible paid, ticketed, or fulfilled orders are waiting for a billing schedule.
      </div>

      <form v-else class="grid gap-4" @submit.prevent="handleSubmit">
        <label class="grid gap-2 text-sm">
          <span class="font-medium text-[color:var(--foreground)]">Order</span>
          <select v-model="form.order_id" class="h-12 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4 outline-none transition focus:border-[color:var(--primary)]" name="billing-order">
            <option value="">Select an order</option>
            <option v-for="order in eligibleOrders" :key="order.id" :value="order.id">
              {{ order.order_number }} · {{ customerName(order.customer_id) }}
            </option>
          </select>
        </label>

        <div v-if="selectedOrder" class="rounded-[22px] border border-[color:var(--outline)] bg-[rgba(244,231,214,0.36)] px-4 py-3 text-sm text-[color:var(--foreground-soft)]">
          Current order total: <span class="font-semibold text-[color:var(--foreground)]">${{ (selectedOrder.total_minor / 100).toFixed(2) }}</span>
        </div>

        <div class="grid gap-4 md:grid-cols-3">
          <label class="grid gap-2 text-sm">
            <span class="font-medium text-[color:var(--foreground)]">Schedule type</span>
            <select v-model="form.schedule_type" class="h-12 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4 outline-none transition focus:border-[color:var(--primary)]" name="billing-schedule-type">
              <option value="monthly">Monthly</option>
              <option value="one_time">One time</option>
            </select>
          </label>

          <label class="grid gap-2 text-sm">
            <span class="font-medium text-[color:var(--foreground)]">First run</span>
            <input v-model="form.next_generation_at" class="h-12 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4 outline-none transition focus:border-[color:var(--primary)]" name="billing-next-generation" type="datetime-local" />
          </label>

          <label class="grid gap-2 text-sm">
            <span class="font-medium text-[color:var(--foreground)]">Amount in cents</span>
            <input v-model="form.amount_minor" class="h-12 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4 outline-none transition focus:border-[color:var(--primary)]" min="1" name="billing-amount-minor" type="number" />
          </label>
        </div>

        <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <label class="grid gap-2 text-sm">
            <span class="font-medium text-[color:var(--foreground)]">Due in days</span>
            <input v-model="form.due_in_days" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4 outline-none transition focus:border-[color:var(--primary)]" min="1" name="billing-due-days" type="number" />
          </label>
          <label class="grid gap-2 text-sm">
            <span class="font-medium text-[color:var(--foreground)]">Grace days</span>
            <input v-model="form.grace_period_days" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4 outline-none transition focus:border-[color:var(--primary)]" min="0" name="billing-grace-days" type="number" />
          </label>
          <label class="grid gap-2 text-sm">
            <span class="font-medium text-[color:var(--foreground)]">Late fee bps</span>
            <input v-model="form.late_fee_rate_bps" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4 outline-none transition focus:border-[color:var(--primary)]" min="1" name="billing-late-fee-bps" type="number" />
          </label>
          <label class="grid gap-2 text-sm">
            <span class="font-medium text-[color:var(--foreground)]">Late fee minimum</span>
            <input v-model="form.late_fee_minimum_minor" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4 outline-none transition focus:border-[color:var(--primary)]" min="0" name="billing-late-fee-minimum" type="number" />
          </label>
        </div>

        <label class="grid gap-2 text-sm">
          <span class="font-medium text-[color:var(--foreground)]">Notes</span>
          <textarea v-model="form.notes" class="min-h-24 rounded-[24px] border border-[color:var(--outline)] bg-white/90 px-4 py-3 outline-none transition focus:border-[color:var(--primary)]" name="billing-notes" placeholder="Monthly service billing for the rental agreement" />
        </label>

        <p v-if="errorMessage" class="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#8a3a2a]">
          {{ errorMessage }}
        </p>

        <Button class="w-full" type="submit">{{ isSubmitting ? 'Saving schedule…' : 'Create billing schedule' }}</Button>
      </form>
    </div>
  </Card>
</template>

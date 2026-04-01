<script setup lang="ts">
import type { CustomerSummary, InventoryBalanceSummary, InventoryItemSummary } from '@leaseops/shared'
import { computed, reactive } from 'vue'

import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'

const props = defineProps<{
  customers: CustomerSummary[]
  items: InventoryItemSummary[]
  balances: InventoryBalanceSummary[]
  errorMessage: string
  isSubmitting: boolean
}>()

const emit = defineEmits<{
  submit: [payload: { customer_id: string; scheduled_start_at: string; scheduled_end_at: string; notes?: string; lines: Array<{ item_id: string; quantity: number }> }]
}>()

function createFutureDate(offsetDays: number): string {
  const date = new Date()
  date.setMinutes(0, 0, 0)
  date.setHours(9)
  date.setDate(date.getDate() + offsetDays)
  return date.toISOString().slice(0, 16)
}

const form = reactive({
  customer_id: '',
  item_id: '',
  quantity: 1,
  scheduled_start_at: createFutureDate(3),
  scheduled_end_at: createFutureDate(7),
  notes: '',
})

const selectedAvailability = computed(() =>
  props.balances
    .filter((balance) => balance.item_id === form.item_id && balance.status === 'in_stock')
    .reduce((sum, balance) => sum + Number(balance.quantity), 0),
)

const canCreate = computed(() => props.customers.length > 0 && props.items.length > 0)
const dateOrderError = computed(() => {
  const start = new Date(form.scheduled_start_at).getTime()
  const end = new Date(form.scheduled_end_at).getTime()

  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return 'Scheduled start and end are required.'
  }

  if (end <= start) {
    return 'Scheduled end must be later than the scheduled start.'
  }

  return ''
})
const canSubmit = computed(() => canCreate.value
  && Boolean(form.customer_id)
  && Boolean(form.item_id)
  && Number(form.quantity) > 0
  && !dateOrderError.value)

function handleSubmit() {
  if (!canSubmit.value) {
    return
  }

  emit('submit', {
    customer_id: form.customer_id || props.customers[0]?.id || '',
    scheduled_start_at: new Date(form.scheduled_start_at).toISOString(),
    scheduled_end_at: new Date(form.scheduled_end_at).toISOString(),
    notes: form.notes || undefined,
    lines: [
      {
        item_id: form.item_id || props.items[0]?.id || '',
        quantity: Number(form.quantity),
      },
    ],
  })
}
</script>

<template>
  <Card class="p-6 md:p-7">
    <div class="space-y-5">
      <div class="space-y-2">
        <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Order intake</p>
        <div>
          <h3 class="text-2xl">Create order</h3>
          <p class="mt-2 text-sm leading-6 text-[color:var(--foreground-soft)]">
            New orders land in awaiting-payment state with a stored pricing snapshot and policy reminders.
          </p>
        </div>
      </div>

      <div v-if="!canCreate" class="rounded-[24px] border border-dashed border-[color:var(--outline)] bg-white/70 px-4 py-5 text-sm text-[color:var(--foreground-soft)]">
        Create at least one customer and keep seeded inventory available before opening a new order.
      </div>

      <form v-else class="grid gap-4" @submit.prevent="handleSubmit">
        <label class="grid gap-2 text-sm">
          <span class="font-medium text-[color:var(--foreground)]">Customer</span>
          <select v-model="form.customer_id" class="h-12 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4 outline-none transition focus:border-[color:var(--primary)]" name="order-customer">
            <option value="">Select a customer</option>
            <option v-for="customer in customers" :key="customer.id" :value="customer.id">
              {{ customer.display_name }}
            </option>
          </select>
        </label>

        <div class="grid gap-4 md:grid-cols-[1fr_140px]">
          <label class="grid gap-2 text-sm">
            <span class="font-medium text-[color:var(--foreground)]">Inventory item</span>
            <select v-model="form.item_id" class="h-12 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4 outline-none transition focus:border-[color:var(--primary)]" name="order-item">
              <option value="">Select a rental item</option>
              <option v-for="item in items" :key="item.id" :value="item.id">
                {{ item.name }} · {{ item.sku }}
              </option>
            </select>
          </label>

          <label class="grid gap-2 text-sm">
            <span class="font-medium text-[color:var(--foreground)]">Quantity</span>
            <input v-model="form.quantity" class="h-12 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4 outline-none transition focus:border-[color:var(--primary)]" min="1" name="order-quantity" required type="number" />
          </label>
        </div>

        <div class="rounded-[22px] border border-[color:var(--outline)] bg-[rgba(216,240,235,0.45)] px-4 py-3 text-sm text-[color:var(--foreground-soft)]">
          Current in-stock availability for the selected item: <span class="font-semibold text-[color:var(--foreground)]">{{ selectedAvailability }}</span>
        </div>

        <div class="grid gap-4 md:grid-cols-2">
          <label class="grid gap-2 text-sm">
            <span class="font-medium text-[color:var(--foreground)]">Scheduled start</span>
            <input v-model="form.scheduled_start_at" class="h-12 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4 outline-none transition focus:border-[color:var(--primary)]" name="order-start" required type="datetime-local" />
          </label>

          <label class="grid gap-2 text-sm">
            <span class="font-medium text-[color:var(--foreground)]">Scheduled end</span>
            <input v-model="form.scheduled_end_at" class="h-12 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4 outline-none transition focus:border-[color:var(--primary)]" name="order-end" required type="datetime-local" />
          </label>
        </div>

        <label class="grid gap-2 text-sm">
          <span class="font-medium text-[color:var(--foreground)]">Notes</span>
          <textarea v-model="form.notes" class="min-h-24 rounded-[24px] border border-[color:var(--outline)] bg-white/90 px-4 py-3 outline-none transition focus:border-[color:var(--primary)]" placeholder="Delivery entrance at east gate" />
        </label>

        <p v-if="props.errorMessage" class="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#8a3a2a]">
          {{ props.errorMessage }}
        </p>
        <p v-if="dateOrderError" class="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#8a3a2a]">
          {{ dateOrderError }}
        </p>

        <Button :disabled="!canSubmit || props.isSubmitting" class="w-full" type="submit">
          {{ props.isSubmitting ? 'Saving order...' : 'Create order' }}
        </Button>
      </form>
    </div>
  </Card>
</template>

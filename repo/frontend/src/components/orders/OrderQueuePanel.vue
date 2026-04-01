<script setup lang="ts">
import type { OrderSummary } from '@leaseops/shared'
import { computed, reactive, watch } from 'vue'

import Card from '@/components/ui/Card.vue'
import PaginationControls from '@/components/ui/PaginationControls.vue'

const props = defineProps<{
  orders: OrderSummary[]
  selectedOrderId: string
}>()

const emit = defineEmits<{
  select: [orderId: string]
}>()

const filters = reactive({
  page: 1,
  payment_status: 'all',
  search: '',
  sort: 'scheduled_start_at:asc',
  status: 'all',
})

const filteredOrders = computed(() => {
  const [sortBy, sortOrder] = filters.sort.split(':') as ['scheduled_start_at' | 'created_at' | 'total_minor', 'asc' | 'desc']
  return [...props.orders]
    .filter((order) => (filters.status === 'all' || order.status === filters.status)
      && (filters.payment_status === 'all' || order.payment_status === filters.payment_status)
      && `${order.order_number} ${order.customer_name}`.toLowerCase().includes(filters.search.toLowerCase()))
    .sort((left, right) => {
      const leftValue = left[sortBy]
      const rightValue = right[sortBy]
      const result = typeof leftValue === 'number' && typeof rightValue === 'number'
        ? leftValue - rightValue
        : String(leftValue).localeCompare(String(rightValue))
      return sortOrder === 'asc' ? result : result * -1
    })
})

const pageSize = 8
const totalPages = computed(() => Math.max(1, Math.ceil(filteredOrders.value.length / pageSize)))
const visibleOrders = computed(() => filteredOrders.value.slice((filters.page - 1) * pageSize, filters.page * pageSize))

watch(() => [filters.payment_status, filters.search, filters.sort, filters.status, props.orders.length], () => {
  filters.page = 1
})

const statusClasses = computed<Record<string, string>>(() => ({
  awaiting_payment: 'bg-[#fff2dd] text-[#8a5d12]',
  paid: 'bg-[#dff3ea] text-[#1f6b52]',
  ticketed: 'bg-[#e1ebff] text-[#315298]',
  fulfilled: 'bg-[#e8f4ef] text-[#285746]',
  cancelled: 'bg-[#fde7e2] text-[#8d4334]',
  refunded: 'bg-[#f1e8fb] text-[#6e4aa0]',
  draft: 'bg-white/80 text-[color:var(--foreground-soft)]',
}))

function formatCurrency(amount: number, currency: string) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
  }).format(amount / 100)
}
</script>

<template>
  <Card class="p-6 md:p-7">
    <div class="space-y-5">
      <div class="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div>
          <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Order queue</p>
          <h3 class="mt-2 text-2xl">Active customer orders</h3>
        </div>
        <p class="text-sm text-[color:var(--foreground-soft)]">Select a record to inspect pricing, timeline, and next actions.</p>
      </div>

      <div class="grid gap-3 md:grid-cols-[1fr_repeat(3,minmax(0,0.7fr))]">
        <input v-model="filters.search" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4" name="order-filter-search" placeholder="Search order or customer" type="text" />
        <select v-model="filters.status" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4" name="order-filter-status">
          <option value="all">All statuses</option>
          <option value="awaiting_payment">Awaiting payment</option>
          <option value="paid">Paid</option>
          <option value="ticketed">Ticketed</option>
          <option value="fulfilled">Fulfilled</option>
          <option value="cancelled">Cancelled</option>
          <option value="refunded">Refunded</option>
        </select>
        <select v-model="filters.payment_status" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4" name="order-filter-payment-status">
          <option value="all">Any payment state</option>
          <option value="unpaid">Unpaid</option>
          <option value="paid">Paid</option>
          <option value="refunded">Refunded</option>
        </select>
        <select v-model="filters.sort" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4" name="order-filter-sort">
          <option value="scheduled_start_at:asc">Scheduled soonest</option>
          <option value="created_at:desc">Newest created</option>
          <option value="total_minor:desc">Highest value</option>
        </select>
      </div>

      <div v-if="orders.length === 0" class="rounded-[24px] border border-dashed border-[color:var(--outline)] bg-white/70 px-4 py-5 text-sm text-[color:var(--foreground-soft)]">
        No orders yet. Create the first order from the intake panel.
      </div>

      <div v-else class="space-y-3">
        <PaginationControls :page="filters.page" :total-items="filteredOrders.length" :total-pages="totalPages" @next="filters.page = Math.min(filters.page + 1, totalPages)" @previous="filters.page = Math.max(filters.page - 1, 1)" />
        <div class="max-h-[520px] space-y-3 overflow-y-auto pr-1">
        <button
          v-for="order in visibleOrders"
          :key="order.id"
          :class="[
            'w-full rounded-[24px] border p-4 text-left transition',
            order.id === selectedOrderId
              ? 'border-[color:var(--primary)] bg-[rgba(255,255,255,0.96)] shadow-[0_20px_48px_rgba(21,45,72,0.12)]'
              : 'border-[color:var(--outline)] bg-white/78 hover:border-[color:var(--primary)]/40 hover:bg-white/92',
          ]"
          type="button"
          @click="emit('select', order.id)"
        >
          <div class="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <div>
              <p class="text-xs uppercase tracking-[0.16em] text-[color:var(--foreground-muted)]">{{ order.order_number }}</p>
              <p class="mt-2 text-lg font-semibold text-[color:var(--foreground)]">{{ order.customer_name }}</p>
              <p class="mt-1 text-sm text-[color:var(--foreground-soft)]">
                {{ new Date(order.scheduled_start_at).toLocaleString() }} - {{ new Date(order.scheduled_end_at).toLocaleString() }}
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2 md:justify-end">
              <span :class="['rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em]', statusClasses[order.status]]">
                {{ order.status.replace('_', ' ') }}
              </span>
              <span class="rounded-full bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--foreground-soft)]">
                {{ order.payment_status }}
              </span>
            </div>
          </div>

          <div class="mt-4 flex flex-col gap-2 text-sm text-[color:var(--foreground-soft)] md:flex-row md:items-center md:justify-between">
            <span>Total snapshot {{ formatCurrency(order.total_minor, order.currency) }}</span>
            <span v-if="order.latest_ticket_status">Ticket {{ order.latest_ticket_status }}</span>
          </div>
        </button>
        </div>
      </div>
    </div>
  </Card>
</template>

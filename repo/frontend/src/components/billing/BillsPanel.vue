<script setup lang="ts">
import type { BillSummary } from '@leaseops/shared'
import { computed, reactive, watch } from 'vue'

import Card from '@/components/ui/Card.vue'
import PaginationControls from '@/components/ui/PaginationControls.vue'

const props = defineProps<{
  bills: BillSummary[]
  selectedBillId: string
}>()

const emit = defineEmits<{
  select: [billId: string]
}>()

const filters = reactive({
  bill_type: 'all',
  search: '',
  sort: 'due_at:asc',
  status: 'all',
  page: 1,
})

const filteredBills = computed(() => {
  const [sortBy, sortOrder] = filters.sort.split(':') as ['due_at' | 'created_at' | 'balance_minor', 'asc' | 'desc']
  return [...props.bills]
    .filter((bill) => (filters.status === 'all' || bill.status === filters.status)
      && (filters.bill_type === 'all' || bill.bill_type === filters.bill_type)
      && `${bill.bill_number} ${bill.customer_name} ${bill.order_number ?? ''}`.toLowerCase().includes(filters.search.toLowerCase()))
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
const totalPages = computed(() => Math.max(1, Math.ceil(filteredBills.value.length / pageSize)))
const visibleBills = computed(() => filteredBills.value.slice((filters.page - 1) * pageSize, filters.page * pageSize))

watch(() => [filters.bill_type, filters.search, filters.sort, filters.status, props.bills.length], () => {
  filters.page = 1
})

function formatCurrency(amount: number, currency: string) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount / 100)
}
</script>

<template>
  <Card class="p-6 md:p-7">
    <div class="space-y-5">
      <div>
        <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Bills</p>
        <h3 class="mt-2 text-2xl">Issued and pending charges</h3>
      </div>

      <div class="grid gap-3 md:grid-cols-[1fr_repeat(3,minmax(0,0.6fr))]">
        <input v-model="filters.search" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="bill-filter-search" placeholder="Search bill, customer, or order" type="text" />
        <select v-model="filters.status" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4" name="bill-filter-status">
          <option value="all">All statuses</option>
          <option value="generated">Generated</option>
          <option value="issued">Issued</option>
          <option value="overdue">Overdue</option>
          <option value="penalized">Penalized</option>
          <option value="waived">Waived</option>
          <option value="paid">Paid</option>
        </select>
        <select v-model="filters.bill_type" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4" name="bill-filter-type">
          <option value="all">All bill types</option>
          <option value="initial">Initial</option>
          <option value="supplemental">Supplemental</option>
          <option value="recurring">Recurring</option>
          <option value="penalty">Penalty</option>
        </select>
        <select v-model="filters.sort" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4" name="bill-filter-sort">
          <option value="due_at:asc">Due soonest</option>
          <option value="created_at:desc">Newest first</option>
          <option value="balance_minor:desc">Highest balance</option>
        </select>
      </div>

      <div v-if="props.bills.length === 0" class="rounded-[24px] border border-dashed border-[color:var(--outline)] bg-white/70 px-4 py-5 text-sm text-[color:var(--foreground-soft)]">
        No bills exist yet. Create a schedule and run billing generation to produce the first record.
      </div>

      <div v-else class="space-y-3">
        <PaginationControls :page="filters.page" :total-items="filteredBills.length" :total-pages="totalPages" @next="filters.page = Math.min(filters.page + 1, totalPages)" @previous="filters.page = Math.max(filters.page - 1, 1)" />
        <div class="max-h-[520px] space-y-3 overflow-y-auto pr-1">
        <button
          v-for="bill in visibleBills"
          :key="bill.id"
          :class="[
            'w-full rounded-[24px] border p-4 text-left transition',
            bill.id === selectedBillId
              ? 'border-[color:var(--primary)] bg-[rgba(255,255,255,0.96)] shadow-[0_20px_48px_rgba(21,45,72,0.12)]'
              : 'border-[color:var(--outline)] bg-white/78 hover:border-[color:var(--primary)]/40 hover:bg-white/92',
          ]"
          type="button"
          @click="emit('select', bill.id)"
        >
          <div class="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <div>
              <p class="text-xs uppercase tracking-[0.16em] text-[color:var(--foreground-muted)]">{{ bill.bill_number }}</p>
              <p class="mt-2 text-lg font-semibold text-[color:var(--foreground)]">{{ bill.customer_name }}</p>
              <p class="mt-1 text-sm text-[color:var(--foreground-soft)]">Due {{ new Date(bill.due_at).toLocaleString() }}</p>
            </div>
            <div class="flex flex-wrap gap-2 md:justify-end">
              <span class="rounded-full bg-[rgba(66,45,31,0.08)] px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--foreground)]">
                {{ bill.bill_type }}
              </span>
              <span class="rounded-full bg-[rgba(27,76,120,0.12)] px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--primary)]">
                {{ bill.status }}
              </span>
            </div>
          </div>

          <div class="mt-4 flex flex-col gap-2 text-sm text-[color:var(--foreground-soft)] md:flex-row md:items-center md:justify-between">
            <span>Total {{ formatCurrency(bill.total_minor, bill.currency) }}</span>
            <span>Balance {{ formatCurrency(bill.balance_minor, bill.currency) }}</span>
          </div>
          <div class="mt-2 flex flex-col gap-1 text-xs text-[color:var(--foreground-muted)] md:flex-row md:items-center md:justify-between">
            <span>Invoice {{ bill.invoice_number ?? 'not issued' }}</span>
            <span>Receipt {{ bill.receipt_number ?? 'not issued' }}</span>
          </div>
        </button>
        </div>
      </div>
    </div>
  </Card>
</template>

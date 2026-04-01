<script setup lang="ts">
import type { BillSummary, PaymentMethod, PaymentPostingSummary } from '@leaseops/shared'
import { computed, reactive, watch } from 'vue'

import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'
import PaginationControls from '@/components/ui/PaginationControls.vue'

const props = defineProps<{
  bills: BillSummary[]
  errorMessage: string
  isSubmitting: boolean
  postings: PaymentPostingSummary[]
}>()

const emit = defineEmits<{
  postOffline: [payload: { customer_id: string; bill_ids: string[]; payment_method: PaymentMethod; amount: { amount_minor: number; currency: string }; payment_reference: string; posted_at: string; notes?: string }]
  postWeChat: [payload: { customer_id: string; bill_ids: string[]; amount: { amount_minor: number; currency: string }; payment_reference: string; posted_at: string; transaction_id: string; notes?: string }]
}>()

function currentDateTime(): string {
  return new Date().toISOString().slice(0, 16)
}

const openBills = computed(() => props.bills.filter((bill) => bill.balance_minor > 0 && ['generated', 'issued', 'partially_paid', 'overdue', 'penalized'].includes(bill.status)))

const offlineForm = reactive({
  bill_id: '',
  payment_method: 'cash' as PaymentMethod,
  amount_minor: '',
  payment_reference: '',
  posted_at: currentDateTime(),
  notes: '',
})

const wechatForm = reactive({
  bill_id: '',
  amount_minor: '',
  payment_reference: '',
  transaction_id: '',
  posted_at: currentDateTime(),
  notes: '',
})

const postingFilters = reactive({
  method: 'all',
  page: 1,
  search: '',
  status: 'all',
})

const selectedOfflineBill = computed(() => openBills.value.find((bill) => bill.id === offlineForm.bill_id) ?? null)
const selectedWeChatBill = computed(() => openBills.value.find((bill) => bill.id === wechatForm.bill_id) ?? null)
const offlineValidationError = computed(() => {
  if (!offlineForm.bill_id) {
    return 'Select a bill before posting a payment.'
  }

  if (!offlineForm.payment_reference.trim()) {
    return 'Payment reference is required.'
  }

  return ''
})
const weChatValidationError = computed(() => {
  if (!wechatForm.bill_id) {
    return 'Select a bill before recording a WeChat payment.'
  }

  if (!wechatForm.payment_reference.trim()) {
    return 'WeChat payment reference is required.'
  }

  if (!wechatForm.transaction_id.trim()) {
    return 'WeChat transaction ID is required.'
  }

  return ''
})
const canSubmitOffline = computed(() => selectedOfflineBill.value != null && !offlineValidationError.value && Number(offlineForm.amount_minor) > 0)
const canSubmitWeChat = computed(() => selectedWeChatBill.value != null && !weChatValidationError.value && Number(wechatForm.amount_minor) > 0)

watch(selectedOfflineBill, (bill) => {
  if (bill) {
    offlineForm.amount_minor = `${bill.balance_minor}`
  }
})

watch(selectedWeChatBill, (bill) => {
  if (bill) {
    wechatForm.amount_minor = `${bill.balance_minor}`
  }
})

const filteredPostings = computed(() => props.postings.filter((posting) => (postingFilters.method === 'all' || posting.payment_method === postingFilters.method)
  && (postingFilters.status === 'all' || posting.status === postingFilters.status)
  && `${posting.payment_reference} ${posting.customer_name}`.toLowerCase().includes(postingFilters.search.toLowerCase())))
const postingPageSize = 5
const postingTotalPages = computed(() => Math.max(1, Math.ceil(filteredPostings.value.length / postingPageSize)))
const visiblePostings = computed(() => filteredPostings.value.slice((postingFilters.page - 1) * postingPageSize, postingFilters.page * postingPageSize))

watch(() => [postingFilters.method, postingFilters.search, postingFilters.status, props.postings.length], () => {
  postingFilters.page = 1
})

function submitOffline() {
  if (!selectedOfflineBill.value || !canSubmitOffline.value) {
    return
  }

  emit('postOffline', {
    customer_id: selectedOfflineBill.value.customer_id,
    bill_ids: [selectedOfflineBill.value.id],
    payment_method: offlineForm.payment_method,
    amount: {
      amount_minor: Number(offlineForm.amount_minor),
      currency: selectedOfflineBill.value.currency,
    },
    payment_reference: offlineForm.payment_reference,
    posted_at: new Date(offlineForm.posted_at).toISOString(),
    notes: offlineForm.notes || undefined,
  })
}

function submitWeChat() {
  if (!selectedWeChatBill.value || !canSubmitWeChat.value) {
    return
  }

  emit('postWeChat', {
    customer_id: selectedWeChatBill.value.customer_id,
    bill_ids: [selectedWeChatBill.value.id],
    amount: {
      amount_minor: Number(wechatForm.amount_minor),
      currency: selectedWeChatBill.value.currency,
    },
    payment_reference: wechatForm.payment_reference,
    posted_at: new Date(wechatForm.posted_at).toISOString(),
    transaction_id: wechatForm.transaction_id,
    notes: wechatForm.notes || undefined,
  })
}
</script>

<template>
  <Card class="p-6 md:p-7">
    <div class="space-y-6">
      <div>
        <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Payments</p>
        <h3 class="mt-2 text-2xl">Post offline or matched WeChat payments</h3>
        <p class="mt-2 text-sm leading-6 text-[color:var(--foreground-soft)]">
          Use real open bills only. Payment references are globally deduplicated before any allocation writes happen, and receipt numbers appear after successful posting.
        </p>
      </div>

      <div v-if="openBills.length === 0" class="rounded-[24px] border border-dashed border-[color:var(--outline)] bg-white/70 px-4 py-5 text-sm text-[color:var(--foreground-soft)]">
        No open generated or issued bills are available for payment posting yet.
      </div>

      <div v-else class="grid gap-5 xl:grid-cols-2">
        <form class="grid gap-4 rounded-[24px] border border-[color:var(--outline)] bg-white/82 p-5" @submit.prevent="submitOffline">
          <div>
            <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Offline posting</p>
            <p class="mt-2 text-sm text-[color:var(--foreground-soft)]">Cash, check, and card postings allocate immediately against the selected bill.</p>
          </div>

          <select v-model="offlineForm.bill_id" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="payment-bill">
            <option value="">Select a bill</option>
            <option v-for="bill in openBills" :key="bill.id" :value="bill.id">
              {{ bill.bill_number }} · {{ bill.customer_name }}
            </option>
          </select>
          <select v-model="offlineForm.payment_method" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="payment-method">
            <option value="cash">Cash</option>
            <option value="check">Check</option>
            <option value="card">Card</option>
          </select>
          <input v-model="offlineForm.amount_minor" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" min="1" name="payment-amount-minor" placeholder="Amount in cents" type="number" />
          <input v-model="offlineForm.payment_reference" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="payment-reference" placeholder="CASH-20260401-001" type="text" />
          <input v-model="offlineForm.posted_at" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="payment-posted-at" type="datetime-local" />
          <textarea v-model="offlineForm.notes" class="min-h-20 rounded-[22px] border border-[color:var(--outline)] bg-white px-4 py-3 outline-none transition focus:border-[color:var(--primary)]" name="payment-notes" placeholder="Front desk payment received" />
          <p v-if="offlineValidationError" class="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#8a3a2a]">{{ offlineValidationError }}</p>
          <Button :disabled="isSubmitting || !canSubmitOffline" type="submit">{{ isSubmitting ? 'Posting payment…' : 'Post offline payment' }}</Button>
        </form>

        <form class="grid gap-4 rounded-[24px] border border-[color:var(--outline)] bg-white/82 p-5" @submit.prevent="submitWeChat">
          <div>
            <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">WeChat notification</p>
            <p class="mt-2 text-sm text-[color:var(--foreground-soft)]">Use this only when the notification can be matched directly to a known customer and bill.</p>
          </div>

          <select v-model="wechatForm.bill_id" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="wechat-bill">
            <option value="">Select a bill</option>
            <option v-for="bill in openBills" :key="bill.id" :value="bill.id">
              {{ bill.bill_number }} · {{ bill.customer_name }}
            </option>
          </select>
          <input v-model="wechatForm.amount_minor" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" min="1" name="wechat-amount-minor" placeholder="Amount in cents" type="number" />
          <input v-model="wechatForm.payment_reference" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="wechat-reference" placeholder="WX-20260401-888" type="text" />
          <input v-model="wechatForm.transaction_id" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="wechat-transaction-id" placeholder="wechat-txn-001" type="text" />
          <input v-model="wechatForm.posted_at" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="wechat-posted-at" type="datetime-local" />
          <textarea v-model="wechatForm.notes" class="min-h-20 rounded-[22px] border border-[color:var(--outline)] bg-white px-4 py-3 outline-none transition focus:border-[color:var(--primary)]" name="wechat-notes" placeholder="Matched local notification" />
          <p v-if="weChatValidationError" class="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#8a3a2a]">{{ weChatValidationError }}</p>
          <Button :disabled="isSubmitting || !canSubmitWeChat" type="submit" variant="secondary">{{ isSubmitting ? 'Recording notification…' : 'Record WeChat payment' }}</Button>
        </form>
      </div>

      <p v-if="errorMessage" class="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#8a3a2a]">{{ errorMessage }}</p>

      <div>
        <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Recent postings</p>
        <div class="mt-3 grid gap-3 md:grid-cols-[1fr_0.7fr_0.7fr]">
          <input v-model="postingFilters.search" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4" name="payment-filter-search" placeholder="Search reference or customer" type="text" />
          <select v-model="postingFilters.method" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4" name="payment-filter-method">
            <option value="all">All methods</option>
            <option value="cash">Cash</option>
            <option value="check">Check</option>
            <option value="card">Card</option>
            <option value="wechat">WeChat</option>
          </select>
          <select v-model="postingFilters.status" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4" name="payment-filter-status">
            <option value="all">All statuses</option>
            <option value="allocated">Allocated</option>
            <option value="posted">Posted</option>
            <option value="duplicate">Duplicate</option>
          </select>
        </div>
        <div class="mt-3 space-y-3">
          <PaginationControls :page="postingFilters.page" :total-items="filteredPostings.length" :total-pages="postingTotalPages" @next="postingFilters.page = Math.min(postingFilters.page + 1, postingTotalPages)" @previous="postingFilters.page = Math.max(postingFilters.page - 1, 1)" />
          <div class="max-h-[220px] space-y-2 overflow-y-auto pr-1">
          <article v-for="posting in visiblePostings" :key="posting.id" class="rounded-[18px] border border-[color:var(--outline)] bg-white/82 px-3 py-2 text-sm text-[color:var(--foreground-soft)]">
            <p class="font-semibold text-[color:var(--foreground)]">{{ posting.payment_reference }} · {{ posting.payment_method }}</p>
            <p class="mt-1">{{ posting.customer_name }} · ${{ (posting.amount_minor / 100).toFixed(2) }} · {{ posting.status }}</p>
            <p class="mt-1 text-xs text-[color:var(--foreground-muted)]">Receipt {{ posting.receipt_number ?? 'pending issuance' }} · Posted {{ new Date(posting.posted_at).toLocaleString() }}</p>
          </article>
          </div>
        </div>
      </div>
    </div>
  </Card>
</template>

<script setup lang="ts">
import type {
  CustomerContactRevealResult,
  OrderActionResult,
  OrderCancellationResult,
  OrderDetail,
  OrderPricingSnapshot,
  OrderRefundPayload,
  OrderReschedulePayload,
} from '@leaseops/shared'
import { computed, reactive } from 'vue'

import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'

const props = defineProps<{
  actionResult: OrderActionResult | OrderCancellationResult | null
  actionState: 'idle' | 'submitting'
  detail: OrderDetail | null
  errorMessage: string
  permissions: {
    canEdit: boolean
    canReschedule: boolean
    canCancel: boolean
    canRefund: boolean
    canFulfill: boolean
    canRevealContact: boolean
  }
  pricingPreview: OrderPricingSnapshot | null
  revealedContact: CustomerContactRevealResult | null
}>()

const emit = defineEmits<{
  markPaid: [orderId: string]
  preview: [orderId: string]
  ticket: [orderId: string]
  fulfill: [orderId: string]
  revealContact: [orderId: string, reason: string]
  reschedule: [orderId: string, payload: OrderReschedulePayload]
  cancel: [orderId: string, reason: string]
  refund: [orderId: string, payload: OrderRefundPayload]
}>()

const rescheduleForm = reactive({
  new_start_at: '',
  new_end_at: '',
  reason: '',
})

const refundForm = reactive({
  amount_minor: '',
  reason: '',
})

const cancellationReason = reactive({
  value: '',
})

const revealReason = reactive({
  value: '',
})

const canMarkPaid = computed(() => props.permissions.canEdit && props.detail?.status === 'awaiting_payment')
const canCreateTicket = computed(() => props.permissions.canEdit && props.detail?.status === 'paid')
const canFulfill = computed(() => props.permissions.canFulfill && props.detail?.status === 'ticketed' && props.detail.ticket?.status === 'ready')
const canReschedule = computed(() => props.permissions.canReschedule && ['draft', 'awaiting_payment', 'paid'].includes(props.detail?.status ?? ''))
const canCancel = computed(() => props.permissions.canCancel && ['draft', 'awaiting_payment', 'paid', 'ticketed'].includes(props.detail?.status ?? ''))
const canRefund = computed(() => props.permissions.canRefund && props.detail?.payment_status === 'paid' && ['paid', 'cancelled'].includes(props.detail.status))
const rescheduleError = computed(() => {
  const start = new Date(rescheduleForm.new_start_at).getTime()
  const end = new Date(rescheduleForm.new_end_at).getTime()

  if (!rescheduleForm.new_start_at || !rescheduleForm.new_end_at) {
    return 'New start and end times are required.'
  }

  if (end <= start) {
    return 'New end time must be later than the new start time.'
  }

  return ''
})
const canSubmitReschedule = computed(() => Boolean(rescheduleForm.reason.trim()) && !rescheduleError.value)
const canSubmitRefund = computed(() => Boolean(refundForm.reason.trim()))
const canSubmitReveal = computed(() => Boolean(revealReason.value.trim()))

function formatCurrency(amount: number, currency: string) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
  }).format(amount / 100)
}

function submitReschedule() {
  if (!props.detail || !canSubmitReschedule.value) {
    return
  }

  emit('reschedule', props.detail.id, {
    new_start_at: new Date(rescheduleForm.new_start_at).toISOString(),
    new_end_at: new Date(rescheduleForm.new_end_at).toISOString(),
    reason: rescheduleForm.reason,
  })
}

function submitCancel() {
  if (!props.detail) {
    return
  }

  emit('cancel', props.detail.id, cancellationReason.value)
}

function submitRefund() {
  if (!props.detail || !canSubmitRefund.value) {
    return
  }

  emit('refund', props.detail.id, {
    amount_minor: refundForm.amount_minor ? Number(refundForm.amount_minor) : undefined,
    reason: refundForm.reason,
  })
}

function submitRevealContact() {
  if (!props.detail || !canSubmitReveal.value) {
    return
  }

  emit('revealContact', props.detail.id, revealReason.value)
}
</script>

<template>
  <Card class="p-6 md:p-7">
    <div v-if="!detail" class="rounded-[24px] border border-dashed border-[color:var(--outline)] bg-white/70 px-4 py-5 text-sm text-[color:var(--foreground-soft)]">
      Select an order to review its pricing snapshot, timeline, and fulfillment controls.
    </div>

    <div v-else class="space-y-6">
      <div class="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div>
          <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Order detail</p>
          <h3 class="mt-2 text-3xl">{{ detail.order_number }}</h3>
          <p class="mt-2 text-sm leading-6 text-[color:var(--foreground-soft)]">
            {{ detail.customer.display_name }}
            <span v-if="detail.customer.email_masked"> · {{ detail.customer.email_masked }}</span>
            <span v-if="detail.customer.phone_masked"> · {{ detail.customer.phone_masked }}</span>
          </p>
        </div>

        <div class="flex flex-wrap gap-2">
          <span class="rounded-full bg-[rgba(27,76,120,0.12)] px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--primary)]">
            {{ detail.status.replace('_', ' ') }}
          </span>
          <span class="rounded-full bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--foreground-soft)]">
            {{ detail.payment_status }}
          </span>
        </div>
      </div>

      <div class="grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
        <div class="rounded-[26px] border border-[color:var(--outline)] bg-white/82 p-5">
          <div class="flex items-center justify-between gap-3">
            <div>
              <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Pricing snapshot</p>
              <p class="mt-2 text-2xl font-semibold">{{ formatCurrency(detail.pricing_snapshot.total_minor, detail.currency) }}</p>
            </div>
            <Button size="sm" variant="secondary" @click="emit('preview', detail.id)">Preview pricing</Button>
          </div>

          <div class="mt-4 grid gap-3">
            <article v-for="line in detail.pricing_snapshot.lines" :key="`${line.item_id}-${line.quantity}-${line.rental_days}`" class="rounded-[22px] border border-[color:var(--outline)] bg-[rgba(243,235,222,0.32)] px-4 py-3">
              <div class="flex items-start justify-between gap-3">
                <div>
                  <p class="font-semibold text-[color:var(--foreground)]">{{ line.item_name }}</p>
                  <p class="mt-1 text-sm text-[color:var(--foreground-soft)]">
                    {{ line.quantity }} unit(s) · {{ line.rental_days }} rental day(s) · {{ formatCurrency(line.unit_rate_minor, detail.currency) }}/day
                  </p>
                </div>
                <p class="text-sm font-semibold text-[color:var(--foreground)]">{{ formatCurrency(line.line_total_minor, detail.currency) }}</p>
              </div>
            </article>
          </div>

          <div class="mt-4 grid gap-2 text-sm text-[color:var(--foreground-soft)]">
            <div class="flex items-center justify-between">
              <span>Subtotal</span>
              <span>{{ formatCurrency(detail.pricing_snapshot.subtotal_minor, detail.currency) }}</span>
            </div>
            <div class="flex items-center justify-between">
              <span>Tax</span>
              <span>{{ formatCurrency(detail.pricing_snapshot.tax_minor, detail.currency) }}</span>
            </div>
            <div class="flex items-center justify-between border-t border-[color:var(--outline)] pt-2 font-semibold text-[color:var(--foreground)]">
              <span>Total</span>
              <span>{{ formatCurrency(detail.pricing_snapshot.total_minor, detail.currency) }}</span>
            </div>
          </div>

          <div v-if="pricingPreview" class="mt-4 rounded-[22px] border border-[color:var(--outline)] bg-[rgba(216,240,235,0.52)] px-4 py-3 text-sm text-[color:var(--foreground-soft)]">
            Preview total: <span class="font-semibold text-[color:var(--foreground)]">{{ formatCurrency(pricingPreview.total_minor, pricingPreview.currency) }}</span>
          </div>
        </div>

        <div class="space-y-4">
          <div class="rounded-[26px] border border-[color:var(--outline)] bg-white/82 p-5">
            <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Schedule and policies</p>
            <div class="mt-4 grid gap-3 text-sm text-[color:var(--foreground-soft)]">
              <p><span class="font-semibold text-[color:var(--foreground)]">Start:</span> {{ new Date(detail.scheduled_start_at).toLocaleString() }}</p>
              <p><span class="font-semibold text-[color:var(--foreground)]">End:</span> {{ new Date(detail.scheduled_end_at).toLocaleString() }}</p>
              <p><span class="font-semibold text-[color:var(--foreground)]">Reschedule cutoff:</span> {{ detail.pricing_snapshot.policy.reschedule_cutoff_hours }} hours before start</p>
              <p><span class="font-semibold text-[color:var(--foreground)]">Cancellation policy:</span> free for {{ detail.pricing_snapshot.policy.cancellation_free_window_minutes }} minutes, then {{ detail.pricing_snapshot.policy.cancellation_fee_percent }}% capped at {{ formatCurrency(detail.pricing_snapshot.policy.cancellation_fee_cap_minor, detail.currency) }}</p>
              <p v-if="detail.notes"><span class="font-semibold text-[color:var(--foreground)]">Notes:</span> {{ detail.notes }}</p>
            </div>
          </div>

          <div class="rounded-[26px] border border-[color:var(--outline)] bg-white/82 p-5">
            <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Protected contact reveal</p>
            <div class="mt-4 grid gap-3 text-sm text-[color:var(--foreground-soft)]">
              <p>Default workspace reads stay masked. Unmasked values require explicit permission and are logged for privacy review.</p>
              <template v-if="permissions.canRevealContact">
                <form class="grid gap-3" @submit.prevent="submitRevealContact">
                  <textarea v-model="revealReason.value" class="min-h-20 rounded-[22px] border border-[color:var(--outline)] bg-white px-4 py-3 outline-none transition focus:border-[color:var(--primary)]" name="reveal-reason" placeholder="Why is the unmasked contact needed right now?" required />
                  <Button :disabled="actionState === 'submitting' || !canSubmitReveal" size="sm" type="submit" variant="secondary">Reveal contact</Button>
                </form>
                <div v-if="revealedContact" class="rounded-[22px] border border-[color:var(--outline)] bg-[rgba(216,240,235,0.44)] px-4 py-3">
                  <p><span class="font-semibold text-[color:var(--foreground)]">Email:</span> {{ revealedContact.email ?? 'Unavailable' }}</p>
                  <p class="mt-1"><span class="font-semibold text-[color:var(--foreground)]">Phone:</span> {{ revealedContact.phone ?? 'Unavailable' }}</p>
                </div>
              </template>
              <p v-else class="rounded-[22px] border border-dashed border-[color:var(--outline)] bg-[rgba(243,235,222,0.24)] px-4 py-4 leading-6">Your role can review masked contact details only. Governance retains privacy-read history for authorized reveals.</p>
            </div>
          </div>

          <div class="rounded-[26px] border border-[color:var(--outline)] bg-white/82 p-5">
            <div class="flex items-center justify-between gap-3">
              <div>
                <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Fulfillment ticket</p>
                <p class="mt-2 text-xl font-semibold text-[color:var(--foreground)]">
                  {{ detail.ticket ? detail.ticket.ticket_number : 'Not created yet' }}
                </p>
              </div>
              <div class="flex flex-wrap gap-2">
                <Button v-if="canMarkPaid" size="sm" @click="emit('markPaid', detail.id)">Mark paid</Button>
                <Button v-if="canCreateTicket" size="sm" @click="emit('ticket', detail.id)">Create ticket</Button>
                <Button v-if="canFulfill" size="sm" @click="emit('fulfill', detail.id)">Fulfill order</Button>
              </div>
            </div>

            <div v-if="detail.ticket" class="mt-4 space-y-3">
              <p class="text-sm text-[color:var(--foreground-soft)]">Current ticket status: <span class="font-semibold text-[color:var(--foreground)]">{{ detail.ticket.status }}</span></p>

              <article v-for="allocation in detail.ticket.allocations" :key="allocation.id" class="rounded-[22px] border border-[color:var(--outline)] bg-[rgba(243,235,222,0.24)] px-4 py-3 text-sm text-[color:var(--foreground-soft)]">
                <p class="font-semibold text-[color:var(--foreground)]">{{ allocation.item_name }}</p>
                <p class="mt-1">{{ allocation.allocated_quantity }} unit(s) from {{ allocation.source_bin_name }} · {{ allocation.status }}</p>
              </article>
            </div>
          </div>
        </div>
      </div>

      <section class="grid gap-4 xl:grid-cols-3">
        <div class="rounded-[26px] border border-[color:var(--outline)] bg-white/82 p-5">
          <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Reschedule</p>
          <form v-if="canReschedule" class="mt-4 grid gap-3" @submit.prevent="submitReschedule">
            <input v-model="rescheduleForm.new_start_at" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="reschedule-start" required type="datetime-local" />
            <input v-model="rescheduleForm.new_end_at" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="reschedule-end" required type="datetime-local" />
            <textarea v-model="rescheduleForm.reason" class="min-h-20 rounded-[22px] border border-[color:var(--outline)] bg-white px-4 py-3 outline-none transition focus:border-[color:var(--primary)]" name="reschedule-reason" placeholder="Customer requested a later delivery slot" required />
            <p v-if="rescheduleError" class="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#8a3a2a]">{{ rescheduleError }}</p>
            <Button :disabled="actionState === 'submitting' || !canSubmitReschedule" type="submit" variant="secondary">Reschedule order</Button>
          </form>
          <p v-else class="mt-4 rounded-[22px] border border-dashed border-[color:var(--outline)] bg-[rgba(243,235,222,0.24)] px-4 py-4 text-sm leading-6 text-[color:var(--foreground-soft)]">
            Rescheduling is only available before fulfillment and outside the 24-hour cutoff window.
          </p>
        </div>

        <div class="rounded-[26px] border border-[color:var(--outline)] bg-white/82 p-5">
          <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Cancel</p>
          <form v-if="canCancel" class="mt-4 grid gap-3" @submit.prevent="submitCancel">
            <textarea v-model="cancellationReason.value" class="min-h-28 rounded-[22px] border border-[color:var(--outline)] bg-white px-4 py-3 outline-none transition focus:border-[color:var(--primary)]" name="cancel-reason" placeholder="Customer no longer requires the rental" required />
            <Button :disabled="actionState === 'submitting'" type="submit" variant="secondary">Cancel order</Button>
          </form>
          <p v-else class="mt-4 rounded-[22px] border border-dashed border-[color:var(--outline)] bg-[rgba(243,235,222,0.24)] px-4 py-4 text-sm leading-6 text-[color:var(--foreground-soft)]">
            Cancellation is available only while the order is still open or ticketed.
          </p>
        </div>

        <div class="rounded-[26px] border border-[color:var(--outline)] bg-white/82 p-5">
          <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Refund</p>
          <form v-if="canRefund" class="mt-4 grid gap-3" @submit.prevent="submitRefund">
            <input v-model="refundForm.amount_minor" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" min="1" name="refund-amount" placeholder="Refund amount in cents" type="number" />
            <textarea v-model="refundForm.reason" class="min-h-20 rounded-[22px] border border-[color:var(--outline)] bg-white px-4 py-3 outline-none transition focus:border-[color:var(--primary)]" name="refund-reason" placeholder="Approved reversal after cancellation" required />
            <Button :disabled="actionState === 'submitting' || !canSubmitRefund" type="submit" variant="secondary">Refund order</Button>
          </form>
          <p v-else class="mt-4 rounded-[22px] border border-dashed border-[color:var(--outline)] bg-[rgba(243,235,222,0.24)] px-4 py-4 text-sm leading-6 text-[color:var(--foreground-soft)]">
            Refunds appear only for orders that have already been marked paid and are still eligible under the current policy rules.
          </p>
        </div>
      </section>

      <div v-if="errorMessage" class="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#8a3a2a]">
        {{ errorMessage }}
      </div>

      <div v-if="actionResult" class="rounded-[24px] border border-[color:var(--outline)] bg-[rgba(216,240,235,0.44)] px-4 py-3 text-sm text-[color:var(--foreground-soft)]">
        <p>
          Latest action result: <span class="font-semibold text-[color:var(--foreground)]">{{ actionResult.status }}</span>
          <span v-if="'cancellation_fee' in actionResult"> · Fee {{ formatCurrency(actionResult.cancellation_fee.amount_minor, actionResult.cancellation_fee.currency) }}</span>
        </p>
      </div>

      <div class="rounded-[26px] border border-[color:var(--outline)] bg-white/82 p-5">
        <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Timeline</p>
        <div class="mt-4 max-h-[320px] space-y-3 overflow-y-auto pr-1">
          <article v-for="entry in detail.timeline" :key="entry.id" class="rounded-[22px] border border-[color:var(--outline)] bg-[rgba(243,235,222,0.24)] px-4 py-3">
            <div class="flex flex-col gap-1 md:flex-row md:items-start md:justify-between">
              <div>
                <p class="font-semibold text-[color:var(--foreground)]">{{ entry.summary }}</p>
                <p class="mt-1 text-sm text-[color:var(--foreground-soft)]">{{ entry.actor_display_name ?? 'System' }}</p>
              </div>
              <p class="text-sm text-[color:var(--foreground-muted)]">{{ new Date(entry.created_at).toLocaleString() }}</p>
            </div>
          </article>
        </div>
      </div>
    </div>
  </Card>
</template>

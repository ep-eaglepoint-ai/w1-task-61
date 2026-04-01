<script setup lang="ts">
import type { BillActionResult, BillDetail } from '@leaseops/shared'
import { reactive } from 'vue'

import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'

const props = defineProps<{
  latestAction: BillActionResult | null
  actionState: 'idle' | 'submitting'
  bill: BillDetail | null
  errorMessage: string
  permissions: {
    canIssue: boolean
    canWaive: boolean
  }
}>()

const emit = defineEmits<{
  issue: [billId: string]
  waive: [billId: string, payload: { reason: string }]
}>()

const waiveForm = reactive({ reason: '' })

function formatCurrency(amount: number, currency: string) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount / 100)
}

function handleWaive() {
  if (!props.bill) {
    return
  }

  emit('waive', props.bill.id, { reason: waiveForm.reason })
}
</script>

<template>
  <Card class="p-6 md:p-7">
    <div v-if="!bill" class="rounded-[24px] border border-dashed border-[color:var(--outline)] bg-white/70 px-4 py-5 text-sm text-[color:var(--foreground-soft)]">
      Select a bill to inspect lines, issue the invoice, or record a waiver receipt.
    </div>

    <div v-else class="space-y-6">
      <div class="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div>
          <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Bill detail</p>
          <h3 class="mt-2 text-3xl">{{ bill.bill_number }}</h3>
          <p class="mt-2 text-sm leading-6 text-[color:var(--foreground-soft)]">
            {{ bill.customer_name }}
            <span v-if="bill.order_number"> · {{ bill.order_number }}</span>
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          <span class="rounded-full bg-[rgba(66,45,31,0.08)] px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--foreground)]">{{ bill.bill_type }}</span>
          <span class="rounded-full bg-[rgba(27,76,120,0.12)] px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--primary)]">{{ bill.status }}</span>
        </div>
      </div>

      <div class="grid gap-4 xl:grid-cols-[1fr_0.9fr]">
        <div class="rounded-[26px] border border-[color:var(--outline)] bg-white/82 p-5">
          <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Line items</p>
          <div class="mt-4 space-y-3">
            <article v-for="line in bill.lines" :key="line.id" class="rounded-[22px] border border-[color:var(--outline)] bg-[rgba(244,231,214,0.26)] px-4 py-3">
              <div class="flex items-start justify-between gap-3">
                <div>
                  <p class="font-semibold text-[color:var(--foreground)]">{{ line.description }}</p>
                  <p class="mt-1 text-sm text-[color:var(--foreground-soft)]">{{ line.line_type }} · {{ line.quantity }} unit(s)</p>
                </div>
                <p class="text-sm font-semibold text-[color:var(--foreground)]">{{ formatCurrency(line.line_total_minor, bill.currency) }}</p>
              </div>
            </article>
          </div>

          <div class="mt-4 grid gap-2 text-sm text-[color:var(--foreground-soft)]">
            <div class="flex items-center justify-between"><span>Subtotal</span><span>{{ formatCurrency(bill.subtotal_minor, bill.currency) }}</span></div>
            <div class="flex items-center justify-between"><span>Penalty</span><span>{{ formatCurrency(bill.penalty_minor, bill.currency) }}</span></div>
            <div class="flex items-center justify-between"><span>Waived</span><span>{{ formatCurrency(bill.amount_waived_minor, bill.currency) }}</span></div>
            <div class="flex items-center justify-between border-t border-[color:var(--outline)] pt-2 font-semibold text-[color:var(--foreground)]"><span>Balance</span><span>{{ formatCurrency(bill.balance_minor, bill.currency) }}</span></div>
          </div>
        </div>

        <div class="space-y-4">
          <div class="rounded-[26px] border border-[color:var(--outline)] bg-white/82 p-5">
            <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Documents</p>
            <div class="mt-4 space-y-3 text-sm text-[color:var(--foreground-soft)]">
              <p><span class="font-semibold text-[color:var(--foreground)]">Due:</span> {{ new Date(bill.due_at).toLocaleString() }}</p>
              <p><span class="font-semibold text-[color:var(--foreground)]">Generated:</span> {{ new Date(bill.generated_at).toLocaleString() }}</p>
              <p v-if="bill.invoice"><span class="font-semibold text-[color:var(--foreground)]">Invoice:</span> {{ bill.invoice.invoice_number }}</p>
              <p v-else>Invoice has not been issued yet.</p>
              <p v-if="bill.receipt">
                <span class="font-semibold text-[color:var(--foreground)]">Receipt:</span>
                {{ bill.receipt.receipt_number }} · {{ bill.receipt.receipt_type }} · {{ formatCurrency(bill.receipt.amount_minor, bill.currency) }}
              </p>
              <p v-else>No receipt has been issued for this bill yet.</p>
            </div>

            <div class="mt-4 flex flex-wrap gap-2">
              <Button v-if="permissions.canIssue && bill.status === 'generated'" :disabled="actionState === 'submitting'" size="sm" @click="emit('issue', bill.id)">Issue invoice</Button>
            </div>
          </div>

          <div class="rounded-[26px] border border-[color:var(--outline)] bg-white/82 p-5">
            <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Waiver handling</p>
            <form v-if="permissions.canWaive && ['generated', 'issued', 'overdue', 'penalized'].includes(bill.status) && bill.balance_minor > 0" class="mt-4 grid gap-3" @submit.prevent="handleWaive">
              <textarea v-model="waiveForm.reason" class="min-h-24 rounded-[22px] border border-[color:var(--outline)] bg-white px-4 py-3 outline-none transition focus:border-[color:var(--primary)]" name="bill-waive-reason" placeholder="Approved internal write-off for this balance" required />
              <Button :disabled="actionState === 'submitting'" type="submit" variant="secondary">Waive bill</Button>
            </form>
            <p v-else class="mt-4 rounded-[22px] border border-dashed border-[color:var(--outline)] bg-[rgba(244,231,214,0.26)] px-4 py-4 text-sm leading-6 text-[color:var(--foreground-soft)]">
              Waiver is only available for open generated or issued balances. Use this form for approved write-off decisions.
            </p>
          </div>
        </div>
      </div>

      <div v-if="errorMessage" class="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#8a3a2a]">{{ errorMessage }}</div>
      <div v-if="latestAction" class="rounded-[24px] border border-[color:var(--outline)] bg-[rgba(216,240,235,0.44)] px-4 py-3 text-sm text-[color:var(--foreground-soft)]">
        Latest billing action: <span class="font-semibold text-[color:var(--foreground)]">{{ latestAction.status }}</span>
      </div>
    </div>
  </Card>
</template>

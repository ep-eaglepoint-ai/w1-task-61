<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed } from 'vue'

import BillDetailPanel from '@/components/billing/BillDetailPanel.vue'
import DirectBillForm from '@/components/billing/DirectBillForm.vue'
import BillingRunsPanel from '@/components/billing/BillingRunsPanel.vue'
import BillingScheduleForm from '@/components/billing/BillingScheduleForm.vue'
import BillingSummaryPanel from '@/components/billing/BillingSummaryPanel.vue'
import BillsPanel from '@/components/billing/BillsPanel.vue'
import PaymentPostingPanel from '@/components/billing/PaymentPostingPanel.vue'
import ReconciliationPanel from '@/components/billing/ReconciliationPanel.vue'
import { useAuthStore } from '@/stores/auth'
import { useBillingStore } from '@/stores/billing'

const authStore = useAuthStore()
const billingStore = useBillingStore()
const {
  actionState,
  bills,
  billingError,
  customers,
  fundLedgerEntries,
  isLoading,
  latestAction,
  metrics,
  orders,
  postings,
  reconciliationRuns,
  runs,
  schedules,
  selectedBill,
  selectedBillId,
  selectedReconciliationRun,
  statementImports,
} = storeToRefs(billingStore)

const permissions = computed(() => ({
  canGenerate: authStore.hasPermission('billing.generate'),
  canIssue: authStore.hasPermission('billing.issue'),
  canWaive: authStore.hasPermission('billing.waive'),
  canPost: authStore.hasPermission('payments.post'),
  canReconcile: authStore.hasPermission('payments.reconcile'),
  canImport: authStore.hasPermission('payments.import_wechat'),
}))

</script>

<template>
  <div class="grid gap-5">
    <BillingSummaryPanel :metrics="metrics" />

    <PaymentPostingPanel
      v-if="permissions.canPost"
      :bills="bills"
      :error-message="billingError"
      :is-submitting="actionState === 'submitting'"
      :postings="postings"
      @post-offline="billingStore.postOfflinePaymentRecord"
      @post-we-chat="billingStore.postWeChatNotification"
    />

    <section class="grid gap-5 xl:grid-cols-[0.9fr_0.9fr_1.2fr]">
      <BillingScheduleForm
        v-if="permissions.canGenerate"
        :customers="customers"
        :error-message="billingError"
        :is-submitting="actionState === 'submitting'"
        :orders="orders"
        :schedules="schedules"
        @submit="billingStore.createSchedule"
      />
      <DirectBillForm
        v-if="permissions.canGenerate"
        :customers="customers"
        :error-message="billingError"
        :is-submitting="actionState === 'submitting'"
        :orders="orders"
        @submit="billingStore.createBillRecord"
      />
      <BillingRunsPanel
        :can-run-generation="permissions.canGenerate"
        :is-submitting="actionState === 'submitting'"
        :runs="runs"
        @refresh="billingStore.loadWorkspaceData"
        @run-monthly="billingStore.runGeneration({ run_type: 'monthly' })"
        @run-penalty="billingStore.runGeneration({ run_type: 'penalty' })"
      />
    </section>

    <section class="grid gap-5 xl:grid-cols-[0.85fr_1.15fr]">
      <BillsPanel :bills="bills" :selected-bill-id="selectedBillId" @select="billingStore.loadBillDetail" />
      <BillDetailPanel
        :action-state="actionState"
        :bill="selectedBill"
        :error-message="billingError"
        :latest-action="latestAction"
        :permissions="permissions"
        @issue="billingStore.issueBillRecord"
        @waive="billingStore.waiveBillRecord"
      />
    </section>

    <ReconciliationPanel
      v-if="permissions.canImport || permissions.canReconcile"
      :error-message="billingError"
      :fund-ledger-entries="fundLedgerEntries"
      :is-submitting="actionState === 'submitting'"
      :reconciliation-runs="reconciliationRuns"
      :selected-run="selectedReconciliationRun"
      :statement-imports="statementImports"
      @import-statement="billingStore.importStatement"
      @run-reconciliation="billingStore.runReconciliationRecord"
      @select-run="billingStore.loadReconciliationRun"
    />

    <p v-if="isLoading" class="text-sm text-[color:var(--foreground-soft)]">Loading billing workspace…</p>
  </div>
</template>

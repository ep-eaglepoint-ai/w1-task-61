import type {
  BillActionResult,
  BillCreatePayload,
  BillDetail,
  BillSummary,
  BillWaivePayload,
  DuplicateReferenceResult,
  FundLedgerEntrySummary,
  BillingRunRequest,
  BillingRunSummary,
  BillingScheduleCreatePayload,
  BillingScheduleSummary,
  CustomerSummary,
  OrderSummary,
  PaymentPostingPayload,
  PaymentPostingSummary,
  ReconciliationRunDetail,
  ReconciliationRunRequest,
  ReconciliationRunSummary,
  StatementImportPayload,
  StatementImportSummary,
  WeChatNotificationPayload,
} from '@leaseops/shared'
import { defineStore } from 'pinia'
import { computed, shallowRef } from 'vue'

import { getJson, requestJson } from '@/lib/api'
import { useAuthStore } from '@/stores/auth'

export const useBillingStore = defineStore('billing', () => {
  const authStore = useAuthStore()

  function canGenerateBillingRuns() {
    return authStore.hasPermission('billing.generate')
  }

  const schedules = shallowRef<BillingScheduleSummary[]>([])
  const runs = shallowRef<BillingRunSummary[]>([])
  const bills = shallowRef<BillSummary[]>([])
  const postings = shallowRef<PaymentPostingSummary[]>([])
  const statementImports = shallowRef<StatementImportSummary[]>([])
  const reconciliationRuns = shallowRef<ReconciliationRunSummary[]>([])
  const selectedReconciliationRun = shallowRef<ReconciliationRunDetail | null>(null)
  const fundLedgerEntries = shallowRef<FundLedgerEntrySummary[]>([])
  const orders = shallowRef<OrderSummary[]>([])
  const customers = shallowRef<CustomerSummary[]>([])
  const selectedBillId = shallowRef('')
  const selectedBill = shallowRef<BillDetail | null>(null)
  const latestAction = shallowRef<BillActionResult | null>(null)
  const billingError = shallowRef('')
  const isLoading = shallowRef(false)
  const actionState = shallowRef<'idle' | 'submitting'>('idle')

  const metrics = computed(() => ({
    activeSchedules: schedules.value.filter((schedule) => schedule.status === 'active').length,
    generatedBills: bills.value.filter((bill) => bill.status === 'generated').length,
    overdueBills: bills.value.filter((bill) => ['overdue', 'penalized'].includes(bill.status)).length,
    postedPayments: postings.value.length,
    unmatchedExternal: reconciliationRuns.value[0]?.unmatched_external_count ?? 0,
  }))

  function resetState() {
    schedules.value = []
    runs.value = []
    bills.value = []
    postings.value = []
    statementImports.value = []
    reconciliationRuns.value = []
    selectedReconciliationRun.value = null
    fundLedgerEntries.value = []
    orders.value = []
    customers.value = []
    selectedBillId.value = ''
    selectedBill.value = null
    latestAction.value = null
    billingError.value = ''
    isLoading.value = false
    actionState.value = 'idle'
  }

  async function loadWorkspaceData() {
    if (!authStore.accessToken) {
      return
    }

    isLoading.value = true
    billingError.value = ''

    try {
      const canPostPayments = authStore.hasPermission('payments.post')
      const canImportWeChat = authStore.hasPermission('payments.import_wechat')
      const canReconcilePayments = authStore.hasPermission('payments.reconcile')

      const [scheduleData, runData, billData, orderData, customerData, postingData, importData, reconciliationData, fundLedgerData] = await Promise.all([
        getJson<BillingScheduleSummary[]>('/api/v1/billing/schedules', { accessToken: authStore.accessToken }),
        getJson<BillingRunSummary[]>('/api/v1/billing/generation-runs', { accessToken: authStore.accessToken }),
        getJson<BillSummary[]>('/api/v1/bills', { accessToken: authStore.accessToken }),
        getJson<OrderSummary[]>('/api/v1/orders', { accessToken: authStore.accessToken }),
        getJson<CustomerSummary[]>('/api/v1/customers', { accessToken: authStore.accessToken }),
        canPostPayments ? getJson<PaymentPostingSummary[]>('/api/v1/payments/offline-postings', { accessToken: authStore.accessToken }) : Promise.resolve([]),
        canImportWeChat ? getJson<StatementImportSummary[]>('/api/v1/payments/wechat/statement-imports', { accessToken: authStore.accessToken }) : Promise.resolve([]),
        canReconcilePayments ? getJson<ReconciliationRunSummary[]>('/api/v1/payments/reconciliation-runs', { accessToken: authStore.accessToken }) : Promise.resolve([]),
        canReconcilePayments ? getJson<FundLedgerEntrySummary[]>('/api/v1/payments/fund-ledger', { accessToken: authStore.accessToken }) : Promise.resolve([]),
      ])

      schedules.value = scheduleData
      runs.value = runData
      bills.value = billData
      postings.value = postingData
      statementImports.value = importData
      reconciliationRuns.value = reconciliationData
      fundLedgerEntries.value = fundLedgerData
      orders.value = orderData
      customers.value = customerData

      if (selectedBillId.value) {
        await loadBillDetail(selectedBillId.value)
      } else if (billData[0]) {
        await loadBillDetail(billData[0].id)
      } else {
        selectedBill.value = null
      }
    } catch (error) {
      billingError.value = error instanceof Error ? error.message : 'Unable to load the billing workspace.'
    } finally {
      isLoading.value = false
    }
  }

  async function loadBillDetail(billId: string) {
    if (!authStore.accessToken) {
      return
    }

    selectedBillId.value = billId
    billingError.value = ''

    try {
      selectedBill.value = await getJson<BillDetail>(`/api/v1/bills/${billId}`, { accessToken: authStore.accessToken })
    } catch (error) {
      billingError.value = error instanceof Error ? error.message : 'Unable to load bill detail.'
    }
  }

  async function createSchedule(payload: BillingScheduleCreatePayload) {
    if (!authStore.accessToken || !authStore.csrfToken) {
      return
    }

    actionState.value = 'submitting'
    billingError.value = ''

    try {
      const result = await requestJson<BillingScheduleSummary[]>('/api/v1/billing/schedules', {
        method: 'POST',
        accessToken: authStore.accessToken,
        csrfToken: authStore.csrfToken,
        signed: true,
        body: payload,
      })
      schedules.value = result
      await loadWorkspaceData()
    } catch (error) {
      billingError.value = error instanceof Error ? error.message : 'Unable to create the billing schedule.'
    } finally {
      actionState.value = 'idle'
    }
  }

  async function createBillRecord(payload: BillCreatePayload) {
    if (!authStore.accessToken || !authStore.csrfToken) {
      return
    }

    actionState.value = 'submitting'
    billingError.value = ''

    try {
      bills.value = await requestJson<BillSummary[]>('/api/v1/bills', {
        method: 'POST',
        accessToken: authStore.accessToken,
        csrfToken: authStore.csrfToken,
        signed: true,
        body: payload,
      })
      await loadWorkspaceData()
    } catch (error) {
      billingError.value = error instanceof Error ? error.message : 'Unable to create the bill.'
    } finally {
      actionState.value = 'idle'
    }
  }

  async function postOfflinePaymentRecord(payload: PaymentPostingPayload) {
    if (!authStore.accessToken || !authStore.csrfToken) {
      return
    }

    actionState.value = 'submitting'
    billingError.value = ''

    try {
      const result = await requestJson<PaymentPostingSummary | DuplicateReferenceResult>('/api/v1/payments/offline-postings', {
        method: 'POST',
        accessToken: authStore.accessToken,
        csrfToken: authStore.csrfToken,
        signed: true,
        body: payload,
      })

      if ('result' in result) {
        billingError.value = `Payment reference ${result.payment_reference} has already been used.`
        return
      }

      await loadWorkspaceData()
    } catch (error) {
      billingError.value = error instanceof Error ? error.message : 'Unable to post the payment.'
    } finally {
      actionState.value = 'idle'
    }
  }

  async function importStatement(payload: StatementImportPayload) {
    if (!authStore.accessToken || !authStore.csrfToken) {
      return
    }

    actionState.value = 'submitting'
    billingError.value = ''

    try {
      statementImports.value = await requestJson<StatementImportSummary[]>('/api/v1/payments/wechat/statement-imports', {
        method: 'POST',
        accessToken: authStore.accessToken,
        csrfToken: authStore.csrfToken,
        signed: true,
        body: payload,
      })
      await loadWorkspaceData()
    } catch (error) {
      billingError.value = error instanceof Error ? error.message : 'Unable to import the statement.'
    } finally {
      actionState.value = 'idle'
    }
  }

  async function postWeChatNotification(payload: WeChatNotificationPayload) {
    if (!authStore.accessToken || !authStore.csrfToken) {
      return
    }

    actionState.value = 'submitting'
    billingError.value = ''

    try {
      const result = await requestJson<PaymentPostingSummary | DuplicateReferenceResult>('/api/v1/payments/wechat/notifications', {
        method: 'POST',
        accessToken: authStore.accessToken,
        csrfToken: authStore.csrfToken,
        signed: true,
        body: payload,
      })

      if ('result' in result) {
        billingError.value = `WeChat reference ${result.payment_reference} has already been processed.`
        return
      }

      await loadWorkspaceData()
    } catch (error) {
      billingError.value = error instanceof Error ? error.message : 'Unable to ingest the WeChat notification.'
    } finally {
      actionState.value = 'idle'
    }
  }

  async function runReconciliationRecord(payload: ReconciliationRunRequest) {
    if (!authStore.accessToken || !authStore.csrfToken) {
      return
    }

    actionState.value = 'submitting'
    billingError.value = ''

    try {
      reconciliationRuns.value = await requestJson<ReconciliationRunSummary[]>('/api/v1/payments/reconciliation-runs', {
        method: 'POST',
        accessToken: authStore.accessToken,
        csrfToken: authStore.csrfToken,
        signed: true,
        body: payload,
      })

      if (reconciliationRuns.value[0]) {
        await loadReconciliationRun(reconciliationRuns.value[0].id)
      }

      await loadWorkspaceData()
    } catch (error) {
      billingError.value = error instanceof Error ? error.message : 'Unable to run reconciliation.'
    } finally {
      actionState.value = 'idle'
    }
  }

  async function loadReconciliationRun(runId: string) {
    if (!authStore.accessToken) {
      return
    }

    billingError.value = ''

    try {
      selectedReconciliationRun.value = await getJson<ReconciliationRunDetail>(`/api/v1/payments/reconciliation-runs/${runId}`, {
        accessToken: authStore.accessToken,
      })
    } catch (error) {
      billingError.value = error instanceof Error ? error.message : 'Unable to load reconciliation run detail.'
    }
  }

  async function runGeneration(payload: BillingRunRequest) {
    if (!authStore.accessToken || !authStore.csrfToken) {
      return
    }

    if (!canGenerateBillingRuns()) {
      billingError.value = 'You do not have permission to trigger billing generation runs.'
      return
    }

    actionState.value = 'submitting'
    billingError.value = ''

    try {
      const result = await requestJson<BillingRunSummary[]>('/api/v1/billing/generation-runs', {
        method: 'POST',
        accessToken: authStore.accessToken,
        csrfToken: authStore.csrfToken,
        signed: true,
        body: payload,
      })
      runs.value = result
      await loadWorkspaceData()
    } catch (error) {
      billingError.value = error instanceof Error ? error.message : 'Unable to run billing generation.'
    } finally {
      actionState.value = 'idle'
    }
  }

  async function issueBillRecord(billId: string) {
    if (!authStore.accessToken || !authStore.csrfToken) {
      return
    }

    actionState.value = 'submitting'
    billingError.value = ''

    try {
      latestAction.value = await requestJson<BillActionResult>(`/api/v1/bills/${billId}/issue`, {
        method: 'POST',
        accessToken: authStore.accessToken,
        csrfToken: authStore.csrfToken,
        signed: true,
      })
      await loadWorkspaceData()
    } catch (error) {
      billingError.value = error instanceof Error ? error.message : 'Unable to issue the bill.'
    } finally {
      actionState.value = 'idle'
    }
  }

  async function waiveBillRecord(billId: string, payload: BillWaivePayload) {
    if (!authStore.accessToken || !authStore.csrfToken) {
      return
    }

    actionState.value = 'submitting'
    billingError.value = ''

    try {
      latestAction.value = await requestJson<BillActionResult>(`/api/v1/bills/${billId}/waive`, {
        method: 'POST',
        accessToken: authStore.accessToken,
        csrfToken: authStore.csrfToken,
        signed: true,
        body: payload,
      })
      await loadWorkspaceData()
    } catch (error) {
      billingError.value = error instanceof Error ? error.message : 'Unable to waive the bill.'
    } finally {
      actionState.value = 'idle'
    }
  }

  return {
    actionState,
    bills,
    billingError,
    createBillRecord,
    createSchedule,
    customers,
    fundLedgerEntries,
    importStatement,
    isLoading,
    issueBillRecord,
    latestAction,
    loadBillDetail,
    loadReconciliationRun,
    loadWorkspaceData,
    metrics,
    orders,
    postOfflinePaymentRecord,
    postWeChatNotification,
    postings,
    reconciliationRuns,
    resetState,
    runGeneration,
    runReconciliationRecord,
    runs,
    schedules,
    selectedBill,
    selectedBillId,
    selectedReconciliationRun,
    statementImports,
    waiveBillRecord,
  }
})

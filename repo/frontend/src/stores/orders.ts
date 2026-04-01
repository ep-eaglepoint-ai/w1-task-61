import type {
  CustomerContactRevealResult,
  CustomerCreatePayload,
  CustomerSummary,
  FulfillmentTicketSummary,
  InventoryBalanceSummary,
  InventoryItemSummary,
  OrderActionResult,
  OrderCancellationResult,
  OrderCreatePayload,
  OrderDetail,
  OrderPricingSnapshot,
  OrderRefundPayload,
  OrderReschedulePayload,
  OrderSummary,
} from '@leaseops/shared'
import { defineStore } from 'pinia'
import { computed, shallowRef } from 'vue'

import { getJson, requestJson } from '@/lib/api'
import { useAuthStore } from '@/stores/auth'
import { useBillingStore } from '@/stores/billing'

export const useOrdersStore = defineStore('orders', () => {
  const authStore = useAuthStore()
  const billingStore = useBillingStore()

  const customers = shallowRef<CustomerSummary[]>([])
  const orders = shallowRef<OrderSummary[]>([])
  const items = shallowRef<InventoryItemSummary[]>([])
  const balances = shallowRef<InventoryBalanceSummary[]>([])
  const selectedOrderId = shallowRef('')
  const selectedOrder = shallowRef<OrderDetail | null>(null)
  const pricingPreview = shallowRef<OrderPricingSnapshot | null>(null)
  const revealedContact = shallowRef<CustomerContactRevealResult | null>(null)
  const latestTicket = shallowRef<FulfillmentTicketSummary | null>(null)
  const actionResult = shallowRef<OrderActionResult | OrderCancellationResult | null>(null)
  const ordersError = shallowRef('')
  const isLoading = shallowRef(false)
  const actionState = shallowRef<'idle' | 'submitting'>('idle')

  const orderMetrics = computed(() => ({
    openCount: orders.value.filter((order) => ['awaiting_payment', 'paid', 'ticketed'].includes(order.status)).length,
    fulfillmentReadyCount: orders.value.filter((order) => order.latest_ticket_status === 'ready').length,
    refundableCount: orders.value.filter((order) => order.payment_status === 'paid').length,
  }))

  function resetState() {
    customers.value = []
    orders.value = []
    items.value = []
    balances.value = []
    selectedOrderId.value = ''
    selectedOrder.value = null
    pricingPreview.value = null
    revealedContact.value = null
    latestTicket.value = null
    actionResult.value = null
    ordersError.value = ''
    isLoading.value = false
    actionState.value = 'idle'
  }

  async function refreshBillingWorkspaceIfVisible() {
    if (!authStore.hasPermission('billing.read')) {
      return
    }

    await billingStore.loadWorkspaceData()
  }

  async function loadWorkspaceData() {
    if (!authStore.accessToken) {
      return
    }

    isLoading.value = true
    ordersError.value = ''

    try {
      const [customerData, orderData, itemData, balanceData] = await Promise.all([
        getJson<CustomerSummary[]>('/api/v1/customers', { accessToken: authStore.accessToken }),
        getJson<OrderSummary[]>('/api/v1/orders', { accessToken: authStore.accessToken }),
        getJson<InventoryItemSummary[]>('/api/v1/items', { accessToken: authStore.accessToken }),
        getJson<InventoryBalanceSummary[]>('/api/v1/inventory/balances', { accessToken: authStore.accessToken }),
      ])

      customers.value = customerData
      orders.value = orderData
      items.value = itemData
      balances.value = balanceData

      if (selectedOrderId.value) {
        await loadOrderDetail(selectedOrderId.value)
      } else if (orderData[0]) {
        await loadOrderDetail(orderData[0].id)
      }
    } catch (error) {
      ordersError.value = error instanceof Error ? error.message : 'Unable to load orders workspace.'
    } finally {
      isLoading.value = false
    }
  }

  async function loadOrderDetail(orderId: string) {
    if (!authStore.accessToken) {
      return
    }

    selectedOrderId.value = orderId
    ordersError.value = ''

    try {
      const detail = await getJson<OrderDetail>(`/api/v1/orders/${orderId}`, {
        accessToken: authStore.accessToken,
      })
      selectedOrder.value = detail
      revealedContact.value = null
      latestTicket.value = detail.ticket
    } catch (error) {
      ordersError.value = error instanceof Error ? error.message : 'Unable to load order detail.'
    }
  }

  async function previewSelectedOrderPricing(orderId?: string) {
    const resolvedOrderId = orderId ?? selectedOrderId.value

    if (!authStore.accessToken || !resolvedOrderId) {
      return
    }

    pricingPreview.value = await requestJson<OrderPricingSnapshot>(`/api/v1/orders/${resolvedOrderId}/price-preview`, {
      method: 'POST',
      accessToken: authStore.accessToken,
    })
  }

  async function createCustomerProfile(payload: CustomerCreatePayload) {
    if (!authStore.accessToken || !authStore.csrfToken) {
      return
    }

    actionState.value = 'submitting'
    ordersError.value = ''

    try {
      const customer = await requestJson<CustomerSummary>('/api/v1/customers', {
        method: 'POST',
        accessToken: authStore.accessToken,
        csrfToken: authStore.csrfToken,
        signed: true,
        body: payload,
      })
      customers.value = [customer, ...customers.value]
    } catch (error) {
      ordersError.value = error instanceof Error ? error.message : 'Unable to create customer.'
    } finally {
      actionState.value = 'idle'
    }
  }

  async function createOrderRecord(payload: OrderCreatePayload) {
    if (!authStore.accessToken || !authStore.csrfToken) {
      return
    }

    actionState.value = 'submitting'
    ordersError.value = ''
    actionResult.value = null

    try {
      const detail = await requestJson<OrderDetail>('/api/v1/orders', {
        method: 'POST',
        accessToken: authStore.accessToken,
        csrfToken: authStore.csrfToken,
        signed: true,
        body: payload,
      })
      selectedOrderId.value = detail.id
      selectedOrder.value = detail
      latestTicket.value = detail.ticket
      await loadWorkspaceData()
      await refreshBillingWorkspaceIfVisible()
    } catch (error) {
      ordersError.value = error instanceof Error ? error.message : 'Unable to create order.'
    } finally {
      actionState.value = 'idle'
    }
  }

  async function runOrderAction<T>(path: string, body: unknown = {}): Promise<T | null> {
    if (!authStore.accessToken || !authStore.csrfToken) {
      return null
    }

    actionState.value = 'submitting'
    ordersError.value = ''

    try {
      return await requestJson<T>(path, {
        method: 'POST',
        accessToken: authStore.accessToken,
        csrfToken: authStore.csrfToken,
        signed: true,
        body,
      })
    } catch (error) {
      ordersError.value = error instanceof Error ? error.message : 'Unable to complete the order action.'
      return null
    } finally {
      actionState.value = 'idle'
    }
  }

  async function markPaid(orderId: string) {
    const result = await runOrderAction<OrderActionResult>(`/api/v1/orders/${orderId}/mark-paid`)

    if (!result) {
      return
    }

    actionResult.value = result
    await loadWorkspaceData()
    await refreshBillingWorkspaceIfVisible()
  }

  async function createTicket(orderId: string) {
    const result = await runOrderAction<FulfillmentTicketSummary>(`/api/v1/orders/${orderId}/ticket`)

    if (!result) {
      return
    }

    latestTicket.value = result
    await loadWorkspaceData()
    await refreshBillingWorkspaceIfVisible()
  }

  async function fulfill(orderId: string) {
    const result = await runOrderAction<OrderActionResult>(`/api/v1/orders/${orderId}/fulfill`)

    if (!result) {
      return
    }

    actionResult.value = result
    await loadWorkspaceData()
    await refreshBillingWorkspaceIfVisible()
  }

  async function reschedule(orderId: string, payload: OrderReschedulePayload) {
    const result = await runOrderAction<OrderActionResult>(`/api/v1/orders/${orderId}/reschedule`, payload)

    if (!result) {
      return
    }

    actionResult.value = result
    await loadWorkspaceData()
    await refreshBillingWorkspaceIfVisible()
  }

  async function cancel(orderId: string, reason: string) {
    const result = await runOrderAction<OrderCancellationResult>(`/api/v1/orders/${orderId}/cancel`, { reason })

    if (!result) {
      return
    }

    actionResult.value = result
    await loadWorkspaceData()
    await refreshBillingWorkspaceIfVisible()
  }

  async function refund(orderId: string, payload: OrderRefundPayload) {
    const result = await runOrderAction<OrderActionResult>(`/api/v1/orders/${orderId}/refund`, payload)

    if (!result) {
      return
    }

    actionResult.value = result
    await loadWorkspaceData()
    await refreshBillingWorkspaceIfVisible()
  }

  async function revealContact(orderId: string, reason: string) {
    const result = await runOrderAction<CustomerContactRevealResult>(`/api/v1/orders/${orderId}/reveal-contact`, { reason })

    if (!result) {
      return
    }

    revealedContact.value = result
  }

  return {
    actionResult,
    actionState,
    balances,
    createCustomerProfile,
    createOrderRecord,
    createTicket,
    customers,
    fulfill,
    isLoading,
    items,
    latestTicket,
    loadOrderDetail,
    loadWorkspaceData,
    markPaid,
    orderMetrics,
    orders,
    ordersError,
    pricingPreview,
    revealContact,
    revealedContact,
    previewSelectedOrderPricing,
    resetState,
    refund,
    reschedule,
    cancel,
    selectedOrder,
    selectedOrderId,
  }
})

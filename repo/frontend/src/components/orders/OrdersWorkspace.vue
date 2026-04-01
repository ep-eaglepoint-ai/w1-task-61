<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed } from 'vue'

import CustomerCreateForm from '@/components/orders/CustomerCreateForm.vue'
import OrderCreateForm from '@/components/orders/OrderCreateForm.vue'
import OrderDetailPanel from '@/components/orders/OrderDetailPanel.vue'
import OrderQueuePanel from '@/components/orders/OrderQueuePanel.vue'
import OrdersSummaryPanel from '@/components/orders/OrdersSummaryPanel.vue'
import { useAuthStore } from '@/stores/auth'
import { useOrdersStore } from '@/stores/orders'

const authStore = useAuthStore()
const ordersStore = useOrdersStore()
const {
  actionResult,
  actionState,
  balances,
  customers,
  isLoading,
  items,
  orderMetrics,
  orders,
  ordersError,
  pricingPreview,
  revealedContact,
  selectedOrder,
  selectedOrderId,
} = storeToRefs(ordersStore)

const permissions = computed(() => ({
  canCreate: authStore.hasPermission('orders.create'),
  canEdit: authStore.hasPermission('orders.edit'),
  canReschedule: authStore.hasPermission('orders.reschedule'),
  canCancel: authStore.hasPermission('orders.cancel'),
  canRefund: authStore.hasPermission('orders.refund'),
  canFulfill: authStore.hasPermission('orders.fulfill'),
  canRevealContact: authStore.hasPermission('privacy.read_unmasked'),
}))

</script>

<template>
  <div class="grid gap-5">
    <OrdersSummaryPanel :balances="balances" :metrics="orderMetrics" />

    <section v-if="permissions.canCreate" class="grid gap-5 xl:grid-cols-[0.95fr_1.05fr]">
      <CustomerCreateForm :error-message="ordersError" :is-submitting="actionState === 'submitting'" @submit="ordersStore.createCustomerProfile" />
      <OrderCreateForm
        :balances="balances"
        :customers="customers"
        :error-message="ordersError"
        :is-submitting="actionState === 'submitting'"
        :items="items"
        @submit="ordersStore.createOrderRecord"
      />
    </section>

    <section class="grid gap-5 xl:grid-cols-[0.85fr_1.15fr]">
      <OrderQueuePanel :orders="orders" :selected-order-id="selectedOrderId" @select="ordersStore.loadOrderDetail" />
      <OrderDetailPanel
        :action-result="actionResult"
        :action-state="actionState"
        :detail="selectedOrder"
        :error-message="ordersError"
        :permissions="permissions"
        :pricing-preview="pricingPreview"
        :revealed-contact="revealedContact"
        @cancel="ordersStore.cancel"
        @fulfill="ordersStore.fulfill"
        @mark-paid="ordersStore.markPaid"
        @preview="ordersStore.previewSelectedOrderPricing"
        @reveal-contact="ordersStore.revealContact"
        @refund="ordersStore.refund"
        @reschedule="ordersStore.reschedule"
        @ticket="ordersStore.createTicket"
      />
    </section>

    <p v-if="isLoading" class="text-sm text-[color:var(--foreground-soft)]">Loading customer service workspace...</p>
  </div>
</template>

export const orderPermissionKeys = {
  read: 'orders.read',
  create: 'orders.create',
  edit: 'orders.edit',
  reschedule: 'orders.reschedule',
  cancel: 'orders.cancel',
  refund: 'orders.refund',
  fulfill: 'orders.fulfill',
} as const

export const orderStatuses = ['draft', 'awaiting_payment', 'paid', 'ticketed', 'fulfilled', 'cancelled', 'refunded'] as const
export const orderPaymentStatuses = ['unpaid', 'paid', 'refunded'] as const
export const ticketStatuses = ['open', 'ready', 'issued', 'closed', 'voided'] as const

export const ordersPolicy = {
  currency: 'USD',
  taxRatePercent: 8,
  rescheduleCutoffHours: 24,
  cancellationFreeWindowMinutes: 15,
  cancellationFeePercent: 10,
  cancellationFeeCapMinor: 5000,
} as const

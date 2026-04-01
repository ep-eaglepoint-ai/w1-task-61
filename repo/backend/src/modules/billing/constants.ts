export const billingPermissionKeys = {
  read: 'billing.read',
  generate: 'billing.generate',
  issue: 'billing.issue',
  waive: 'billing.waive',
  receiptsRead: 'receipts.read',
} as const

export const billingStatuses = ['scheduled', 'generated', 'issued', 'partially_paid', 'paid', 'overdue', 'penalized', 'closed', 'waived'] as const
export const billingScheduleStatuses = ['active', 'paused', 'completed'] as const
export const billingRunStatuses = ['completed', 'completed_with_exceptions', 'failed'] as const

export const billingPolicy = {
  currency: 'USD',
  monthlyRunDay: 1,
  defaultDueInDays: 7,
  defaultGracePeriodDays: 5,
  defaultLateFeeRateBps: 150,
  defaultLateFeeMinimumMinor: 500,
} as const

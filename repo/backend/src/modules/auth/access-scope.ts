import type { AppRole } from '@leaseops/shared'

import { HttpError } from '../../lib/http-error.js'

const fullOrderReadRoles = new Set<AppRole>([
  'administrator',
  'billing_specialist',
  'customer_service_agent',
  'auditor',
])

const fullBillingReadRoles = new Set<AppRole>([
  'administrator',
  'billing_specialist',
  'auditor',
])

const fullInventoryReadRoles = new Set<AppRole>([
  'administrator',
  'operations_manager',
  'warehouse_clerk',
  'auditor',
])

const operationsManagerVisibleOrderStatuses = new Set([
  'awaiting_payment',
  'paid',
  'ticketed',
  'fulfilled',
  'cancelled',
])

const warehouseVisibleOrderStatuses = new Set([
  'paid',
  'ticketed',
  'fulfilled',
])

export interface ScopeActor {
  userId: string
  roles: string[]
}

export interface ScopedOrderRecord {
  id: string
  customer_id: string
  status: string
  created_by: string
}

export interface ScopedCustomerRecord {
  id: string
}

export interface ScopedBillRecord {
  id: string
  customer_id: string
  order_id: string | null
  order_status?: string | null
  order_created_by?: string | null
  customer_created_by?: string | null
}

function hasAnyRole(actor: ScopeActor, roles: Set<AppRole>): boolean {
  return actor.roles.some((role) => roles.has(role as AppRole))
}

function hasRole(actor: ScopeActor, role: AppRole): boolean {
  return actor.roles.includes(role)
}

export function hasFullInventoryRead(actor: ScopeActor): boolean {
  return hasAnyRole(actor, fullInventoryReadRoles)
}

export function canReadOrder(actor: ScopeActor, order: ScopedOrderRecord): boolean {
  if (hasAnyRole(actor, fullOrderReadRoles)) {
    return true
  }

  if (hasRole(actor, 'operations_manager')) {
    return operationsManagerVisibleOrderStatuses.has(order.status)
  }

  if (hasRole(actor, 'warehouse_clerk')) {
    return warehouseVisibleOrderStatuses.has(order.status)
  }

  return false
}

export function filterOrdersForActor<T extends ScopedOrderRecord>(actor: ScopeActor, orders: T[]): T[] {
  return orders.filter((order) => canReadOrder(actor, order))
}

export function filterCustomersForActor<T extends ScopedCustomerRecord>(
  actor: ScopeActor,
  customers: T[],
  orders: ScopedOrderRecord[],
): T[] {
  if (hasAnyRole(actor, fullOrderReadRoles)) {
    return customers
  }

  const visibleCustomerIds = new Set(filterOrdersForActor(actor, orders).map((order) => order.customer_id))
  return customers.filter((customer) => visibleCustomerIds.has(customer.id))
}

export function assertOrderReadScope(actor: ScopeActor, order: ScopedOrderRecord): void {
  if (!canReadOrder(actor, order)) {
    throw new HttpError(404, 'NOT_FOUND', 'Order was not found.')
  }
}

export function canRefundOrder(actor: ScopeActor, order: ScopedOrderRecord): boolean {
  if (hasAnyRole(actor, fullBillingReadRoles) || hasRole(actor, 'administrator')) {
    return true
  }

  if (hasRole(actor, 'customer_service_agent')) {
    return order.created_by === actor.userId
  }

  return false
}

export function assertRefundScope(actor: ScopeActor, order: ScopedOrderRecord): void {
  if (!canRefundOrder(actor, order)) {
    throw new HttpError(403, 'FORBIDDEN', 'You do not have permission to refund this order.')
  }
}

export function canReadInventoryForOrder(actor: ScopeActor, order: ScopedOrderRecord): boolean {
  if (hasFullInventoryRead(actor)) {
    return true
  }

  if (hasRole(actor, 'billing_specialist')) {
    return true
  }

  if (hasRole(actor, 'customer_service_agent')) {
    return order.created_by === actor.userId
  }

  return false
}

export function canReadBill(actor: ScopeActor, bill: ScopedBillRecord): boolean {
  if (hasAnyRole(actor, fullBillingReadRoles)) {
    return true
  }

  if (hasRole(actor, 'operations_manager')) {
    return Boolean(bill.order_status && operationsManagerVisibleOrderStatuses.has(bill.order_status))
  }

  if (hasRole(actor, 'customer_service_agent')) {
    return bill.order_created_by === actor.userId || bill.customer_created_by === actor.userId
  }

  return false
}

export function filterBillsForActor<T extends ScopedBillRecord>(actor: ScopeActor, bills: T[]): T[] {
  return bills.filter((bill) => canReadBill(actor, bill))
}

export function assertBillReadScope(actor: ScopeActor, bill: ScopedBillRecord): void {
  if (!canReadBill(actor, bill)) {
    throw new HttpError(404, 'NOT_FOUND', 'Bill was not found.')
  }
}

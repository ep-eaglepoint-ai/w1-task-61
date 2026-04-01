import { useBillingStore } from '@/stores/billing'
import { useGovernanceStore } from '@/stores/governance'
import { useInventoryStore } from '@/stores/inventory'
import { useOperationsStore } from '@/stores/operations'
import { useOrdersStore } from '@/stores/orders'

export function resetDomainStores() {
  useOrdersStore().resetState()
  useBillingStore().resetState()
  useInventoryStore().resetState()
  useOperationsStore().resetState()
  useGovernanceStore().resetState()
}

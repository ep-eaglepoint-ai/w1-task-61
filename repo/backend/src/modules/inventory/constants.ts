export const inventoryPermissionKeys = {
  read: 'inventory.read',
  move: 'inventory.move',
  historyRead: 'inventory.history.read',
  snapshotRead: 'inventory.snapshot.read',
} as const

export const inventoryStatuses = ['in_stock', 'issued', 'in_transit', 'scrapped'] as const
export const trackingModes = ['standard', 'batch', 'serial'] as const

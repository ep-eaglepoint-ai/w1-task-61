<script setup lang="ts">
import type { InventoryItemSummary, LocationTreeWarehouse } from '@leaseops/shared'
import { reactive, watch } from 'vue'

import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'

const props = defineProps<{
  items: InventoryItemSummary[]
  locations: LocationTreeWarehouse[]
  errorMessage: string
  prefillItemId?: string
}>()

const emit = defineEmits<{
  submit: [payload: {
    item_id: string
    quantity: number
    from_bin_id: string
    from_status: 'in_stock' | 'issued' | 'in_transit' | 'scrapped'
    to_bin_id: string
    to_status: 'in_stock' | 'issued' | 'in_transit' | 'scrapped'
    reason_code: string
  }]
}>()

const form = reactive({
  item_id: 'item_portable_ac',
  quantity: 1,
  from_bin_id: 'bin_a01',
  from_status: 'in_stock' as const,
  to_bin_id: 'bin_b01',
  to_status: 'in_transit' as const,
  reason_code: 'TRANSFER',
})

watch(() => props.prefillItemId, (itemId) => {
  if (itemId) {
    form.item_id = itemId
  }
})

function handleSubmit() {
  emit('submit', {
    item_id: form.item_id,
    quantity: Number(form.quantity),
    from_bin_id: form.from_bin_id,
    from_status: form.from_status,
    to_bin_id: form.to_bin_id,
    to_status: form.to_status,
    reason_code: form.reason_code,
  })
}
</script>

<template>
  <Card class="p-6">
    <div class="space-y-4">
      <div>
        <div class="flex items-center gap-2">
          <Badge variant="accent">Movement console</Badge>
          <Badge variant="subtle">Conflict-safe</Badge>
        </div>
        <h3 class="mt-3 text-2xl">Create inventory movement</h3>
      </div>

      <form class="grid gap-3" @submit.prevent="handleSubmit">
        <select v-model="form.item_id" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4" name="move-item">
          <option v-for="item in props.items" :key="item.id" :value="item.id">{{ item.name }}</option>
        </select>
        <input v-model="form.quantity" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4" min="1" name="move-quantity" type="number" />
        <div class="grid gap-3 md:grid-cols-2">
          <select v-model="form.from_bin_id" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4" name="move-from-bin">
            <option v-for="warehouse in props.locations" :key="warehouse.id" disabled>{{ warehouse.name }}</option>
            <template v-for="warehouse in props.locations" :key="`${warehouse.id}-bins-from`">
              <template v-for="zone in warehouse.zones" :key="`${zone.id}-from`">
                <option v-for="bin in zone.bins" :key="bin.id" :value="bin.id">{{ zone.name }} / {{ bin.name }}</option>
              </template>
            </template>
          </select>
          <select v-model="form.to_bin_id" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4" name="move-to-bin">
            <option v-for="warehouse in props.locations" :key="warehouse.id" disabled>{{ warehouse.name }}</option>
            <template v-for="warehouse in props.locations" :key="`${warehouse.id}-bins-to`">
              <template v-for="zone in warehouse.zones" :key="`${zone.id}-to`">
                <option v-for="bin in zone.bins" :key="bin.id" :value="bin.id">{{ zone.name }} / {{ bin.name }}</option>
              </template>
            </template>
          </select>
        </div>
        <div class="grid gap-3 md:grid-cols-2">
          <select v-model="form.from_status" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4" name="move-from-status">
            <option value="in_stock">in_stock</option>
            <option value="issued">issued</option>
            <option value="in_transit">in_transit</option>
            <option value="scrapped">scrapped</option>
          </select>
          <select v-model="form.to_status" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4" name="move-to-status">
            <option value="in_stock">in_stock</option>
            <option value="issued">issued</option>
            <option value="in_transit">in_transit</option>
            <option value="scrapped">scrapped</option>
          </select>
        </div>
        <select v-model="form.reason_code" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4" name="move-reason">
          <option value="TRANSFER">TRANSFER</option>
          <option value="ISSUE">ISSUE</option>
          <option value="RETURN">RETURN</option>
          <option value="SCRAP">SCRAP</option>
        </select>

        <p v-if="props.errorMessage" class="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#8a3a2a]">
          {{ props.errorMessage }}
        </p>

        <Button class="w-full" type="submit">Commit movement</Button>
      </form>
    </div>
  </Card>
</template>

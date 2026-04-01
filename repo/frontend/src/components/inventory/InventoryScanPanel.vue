<script setup lang="ts">
import type { InventoryScanResult } from '@leaseops/shared'
import { reactive } from 'vue'

import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'

defineProps<{
  errorMessage: string
  isResolving: boolean
  result: InventoryScanResult | null
}>()

const emit = defineEmits<{
  apply: [itemId: string]
  scan: [scanInput: string]
}>()

const form = reactive({ scan_input: '' })

function submit() {
  emit('scan', form.scan_input)
}
</script>

<template>
  <Card class="p-6">
    <div class="space-y-4">
      <div>
        <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Scan resolver</p>
        <h3 class="mt-2 text-2xl">Resolve barcode or SKU input</h3>
        <p class="mt-2 text-sm text-[color:var(--foreground-soft)]">Paste scanner output exactly as received. Barcode, GS1-prefixed, and SKU-style scans are normalized before matching.</p>
      </div>

      <form class="grid gap-3" @submit.prevent="submit">
        <input v-model="form.scan_input" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white/90 px-4" name="inventory-scan-input" placeholder="]C10012345678905 or RENT-AC-01" type="text" />
        <Button :disabled="isResolving" type="submit">{{ isResolving ? 'Resolving scan…' : 'Resolve scan' }}</Button>
      </form>

      <p v-if="errorMessage" class="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#8a3a2a]">{{ errorMessage }}</p>

      <div v-if="result" :class="[
        'rounded-[22px] border px-4 py-4 text-sm',
        result.result === 'matched'
          ? 'border-[rgba(31,107,82,0.2)] bg-[rgba(223,243,234,0.52)] text-[#1f6b52]'
          : result.result === 'ambiguous'
            ? 'border-[rgba(138,93,18,0.2)] bg-[rgba(255,242,221,0.7)] text-[#8a5d12]'
            : 'border-[rgba(141,67,52,0.2)] bg-[rgba(253,231,226,0.76)] text-[#8d4334]',
      ]">
        <p class="font-semibold">{{ result.message }}</p>
        <p class="mt-1 text-xs uppercase tracking-[0.14em] opacity-80">{{ result.parsed_kind }} · {{ result.normalized_scan || 'unparsed' }}</p>

        <div v-if="result.matches.length" class="mt-4 grid gap-2">
          <article v-for="match in result.matches" :key="`${match.item_id}-${match.matched_by}-${match.matched_value}`" class="rounded-[18px] border border-white/60 bg-white/70 px-3 py-3">
            <div class="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <p class="font-semibold text-[color:var(--foreground)]">{{ match.item_name }}</p>
                <p class="mt-1 text-xs uppercase tracking-[0.14em] text-[color:var(--foreground-muted)]">{{ match.sku }} · matched by {{ match.matched_by }}</p>
              </div>
              <Button size="sm" variant="secondary" @click="emit('apply', match.item_id)">Use item</Button>
            </div>
          </article>
        </div>
      </div>
    </div>
  </Card>
</template>

<script setup lang="ts">
import Button from '@/components/ui/Button.vue'

defineProps<{
  page: number
  totalItems: number
  totalPages: number
}>()

const emit = defineEmits<{
  next: []
  previous: []
}>()
</script>

<template>
  <div class="flex items-center justify-between gap-3 rounded-[18px] border border-[color:var(--outline)] bg-white/70 px-3 py-2 text-sm text-[color:var(--foreground-soft)]">
    <p>{{ totalItems }} results · page {{ page }} of {{ totalPages }}</p>
    <div class="flex gap-2">
      <Button :disabled="page <= 1" size="sm" variant="ghost" @click="emit('previous')">Previous</Button>
      <Button :disabled="page >= totalPages" size="sm" variant="secondary" @click="emit('next')">Next</Button>
    </div>
  </div>
</template>

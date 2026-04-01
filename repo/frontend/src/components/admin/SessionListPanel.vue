<script setup lang="ts">
import type { SessionSummary } from '@leaseops/shared'

import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'

const props = defineProps<{
  sessions: SessionSummary[]
}>()

const emit = defineEmits<{
  revoke: [sessionId: string]
}>()
</script>

<template>
  <Card class="p-6">
    <div class="space-y-4">
      <div>
        <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Session control</p>
        <h3 class="mt-2 text-2xl">Active device sessions</h3>
      </div>

      <div class="grid max-h-[34rem] gap-3 overflow-y-auto pr-1">
        <article
          v-for="session in props.sessions"
          :key="session.id"
          class="rounded-[22px] border border-[color:var(--outline)] bg-white/80 p-4"
        >
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="font-semibold">{{ session.device_label }}</p>
              <p class="text-sm text-[color:var(--foreground-soft)]">Last activity {{ new Date(session.last_activity_at).toLocaleString() }}</p>
              <p class="text-sm text-[color:var(--foreground-soft)]">Expires {{ new Date(session.expires_at).toLocaleString() }}</p>
            </div>
            <Button :disabled="session.is_current" size="sm" variant="secondary" @click="emit('revoke', session.id)">
              {{ session.is_current ? 'Current session' : 'Revoke' }}
            </Button>
          </div>
        </article>
      </div>
    </div>
  </Card>
</template>

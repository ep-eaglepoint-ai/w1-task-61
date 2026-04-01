<script setup lang="ts">
import type { ManagedSessionSummary } from '@leaseops/shared'
import { computed, reactive, watch } from 'vue'

import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'
import PaginationControls from '@/components/ui/PaginationControls.vue'

const props = defineProps<{
  sessions: ManagedSessionSummary[]
}>()

const emit = defineEmits<{
  revoke: [sessionId: string]
}>()

const filters = reactive({
  page: 1,
  query: '',
})

const filteredSessions = computed(() => props.sessions.filter((session) => {
  const query = filters.query.trim().toLowerCase()

  if (!query) {
    return true
  }

  return [session.user_display_name, session.username, session.device_label, session.user_roles.join(' ')]
    .join(' ')
    .toLowerCase()
    .includes(query)
}))

const pageSize = 6
const totalPages = computed(() => Math.max(1, Math.ceil(filteredSessions.value.length / pageSize)))
const visibleSessions = computed(() => filteredSessions.value.slice((filters.page - 1) * pageSize, filters.page * pageSize))

watch(() => [filters.query, props.sessions.length], () => {
  filters.page = 1
})
</script>

<template>
  <Card class="p-6">
    <div class="space-y-4">
      <div>
        <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Administrator session inventory</p>
        <h3 class="mt-2 text-2xl">Cross-user device revocation</h3>
        <p class="mt-2 text-sm leading-6 text-[color:var(--foreground-soft)]">
          Review active device sessions across managed users and revoke any session directly from the admin workspace.
        </p>
      </div>

      <input
        v-model="filters.query"
        class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4"
        name="managed-session-search"
        placeholder="Search display name, username, role, or device"
        type="text"
      >

      <PaginationControls
        :page="filters.page"
        :total-items="filteredSessions.length"
        :total-pages="totalPages"
        @next="filters.page = Math.min(filters.page + 1, totalPages)"
        @previous="filters.page = Math.max(filters.page - 1, 1)"
      />

      <div class="grid max-h-[34rem] gap-3 overflow-y-auto pr-1">
        <article
          v-for="session in visibleSessions"
          :key="session.id"
          class="rounded-[22px] border border-[color:var(--outline)] bg-white/80 p-4"
        >
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="font-semibold">{{ session.user_display_name }}</p>
              <p class="text-sm text-[color:var(--foreground-soft)]">{{ session.username }} · {{ session.user_roles.join(', ').replaceAll('_', ' ') }}</p>
              <p class="mt-2 text-sm text-[color:var(--foreground-soft)]">{{ session.device_label }}</p>
              <p class="text-sm text-[color:var(--foreground-soft)]">Last activity {{ new Date(session.last_activity_at).toLocaleString() }}</p>
              <p class="text-sm text-[color:var(--foreground-soft)]">Expires {{ new Date(session.expires_at).toLocaleString() }}</p>
            </div>
            <Button :disabled="session.is_current" size="sm" variant="secondary" @click="emit('revoke', session.id)">
              {{ session.is_current ? 'Current session' : 'Revoke device' }}
            </Button>
          </div>
        </article>

        <p v-if="!visibleSessions.length" class="rounded-[22px] border border-dashed border-[color:var(--outline)] bg-white/70 px-4 py-5 text-sm text-[color:var(--foreground-soft)]">
          No active managed sessions match the current search.
        </p>
      </div>
    </div>
  </Card>
</template>

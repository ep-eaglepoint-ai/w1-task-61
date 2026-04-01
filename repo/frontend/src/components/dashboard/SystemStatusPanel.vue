<script setup lang="ts">
import type { BootstrapPayload, HealthPayload } from '@leaseops/shared'
import { computed } from 'vue'
import { Database, FolderKanban, ScanSearch, Shield } from 'lucide-vue-next'

import Badge from '@/components/ui/Badge.vue'
import Card from '@/components/ui/Card.vue'

const props = defineProps<{
  bootstrap: BootstrapPayload | null
  health: HealthPayload | null
  isLoading: boolean
  errorMessage: string
}>()

const hasError = computed(() => props.errorMessage.length > 0)
const moduleCount = computed(() => props.bootstrap?.modules.length ?? 0)
</script>

<template>
  <Card tone="strong" class="overflow-hidden p-6 md:p-8">
    <div class="grid gap-6 xl:grid-cols-[1.3fr_0.9fr] xl:items-end">
      <div class="space-y-5">
        <div class="flex flex-wrap gap-2">
          <Badge variant="subtle" class="bg-white/12 text-white">Runtime overview</Badge>
          <Badge variant="subtle" class="bg-white/12 text-white">Offline local network mode</Badge>
        </div>

        <div class="space-y-3">
          <h2 class="max-w-3xl text-3xl leading-tight md:text-4xl">Coordinate identity, warehouse, customer service, billing, and governance operations from one suite.</h2>
          <p class="max-w-2xl text-sm leading-6 text-white/74 md:text-base">
            LeaseOps supports secure sign-in, managed-user administration, inventory movement, order pricing snapshots, fulfillment ticketing, offline payment posting, operations enablement, audit controls, and reconciliation workflows under a local, offline-first runtime.
          </p>
        </div>

        <div class="grid gap-3 sm:grid-cols-3">
          <article class="rounded-[18px] bg-white/10 px-4 py-3">
            <p class="text-[11px] uppercase tracking-[0.18em] text-white/60">Identity</p>
            <p class="mt-2 text-sm text-white/82">Login, MFA, session revocation, idle timeout, and request signing controls.</p>
          </article>
          <article class="rounded-[18px] bg-white/10 px-4 py-3">
            <p class="text-[11px] uppercase tracking-[0.18em] text-white/60">Warehouse</p>
            <p class="mt-2 text-sm text-white/82">Ledger movement, projections, snapshots, and issue history with traceability.</p>
          </article>
          <article class="rounded-[18px] bg-white/10 px-4 py-3">
            <p class="text-[11px] uppercase tracking-[0.18em] text-white/60">Customer Service</p>
            <p class="mt-2 text-sm text-white/82">Customer intake, pricing, ticketing, fulfillment, cancellation, and refund handling.</p>
          </article>
          <article class="rounded-[18px] bg-white/10 px-4 py-3 sm:col-span-3">
            <p class="text-[11px] uppercase tracking-[0.18em] text-white/60">Billing & Funds</p>
            <p class="mt-2 text-sm text-white/82">Schedule creation, bill generation, invoice issuance, receipt issuance, and payment reconciliation.</p>
          </article>
          <article class="rounded-[18px] bg-white/10 px-4 py-3 sm:col-span-3">
            <p class="text-[11px] uppercase tracking-[0.18em] text-white/60">Governance</p>
            <p class="mt-2 text-sm text-white/82">Announcements, training, audit logs, flags, monitoring rollups, and cleansing runs.</p>
          </article>
        </div>
      </div>

      <div class="grid gap-3 rounded-[24px] bg-black/10 p-4 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)] md:grid-cols-2 xl:grid-cols-1">
        <article class="flex items-start gap-3 rounded-[20px] bg-white/10 p-4">
          <Database class="mt-0.5 size-5 shrink-0" />
          <div>
            <p class="text-[11px] uppercase tracking-[0.18em] text-white/60">Database</p>
            <strong class="mt-1 block text-lg">{{ health?.checks.database ?? 'unknown' }}</strong>
            <p class="text-sm text-white/64">{{ health?.checks.migrations_applied ?? 0 }} migrations applied</p>
          </div>
        </article>

        <article class="flex items-start gap-3 rounded-[20px] bg-white/10 p-4">
          <Shield class="mt-0.5 size-5 shrink-0" />
          <div>
            <p class="text-[11px] uppercase tracking-[0.18em] text-white/60">Environment</p>
            <strong class="mt-1 block text-lg">{{ bootstrap?.environment ?? 'unknown' }}</strong>
            <p class="text-sm text-white/64">Local deployment controls active</p>
          </div>
        </article>

        <article class="flex items-start gap-3 rounded-[20px] bg-white/10 p-4">
          <ScanSearch class="mt-0.5 size-5 shrink-0" />
          <div>
            <p class="text-[11px] uppercase tracking-[0.18em] text-white/60">API Base</p>
            <strong class="mt-1 block text-lg">{{ bootstrap?.api_base_path ?? 'unknown' }}</strong>
            <p class="text-sm text-white/64">Structured JSON contracts</p>
          </div>
        </article>

        <article class="flex items-start gap-3 rounded-[20px] bg-white/10 p-4">
          <FolderKanban class="mt-0.5 size-5 shrink-0" />
          <div>
            <p class="text-[11px] uppercase tracking-[0.18em] text-white/60">Service modules</p>
            <strong class="mt-1 block text-lg">{{ moduleCount }}</strong>
            <p class="text-sm text-white/64">Role-based workspaces online</p>
          </div>
        </article>
      </div>
    </div>

    <p v-if="isLoading" class="mt-4 text-sm text-white/78">Refreshing runtime status...</p>
    <p v-else-if="hasError" class="mt-4 text-sm text-[#ffd7cb]">
      {{ errorMessage }}
    </p>
  </Card>
</template>

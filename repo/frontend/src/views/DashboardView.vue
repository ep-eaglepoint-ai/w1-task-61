<script setup lang="ts">
import { computed } from 'vue'
import { CheckCircle2, Clock3, ShieldEllipsis } from 'lucide-vue-next'

import SystemStatusPanel from '@/components/dashboard/SystemStatusPanel.vue'
import WorkspaceGrid from '@/components/dashboard/WorkspaceGrid.vue'
import Badge from '@/components/ui/Badge.vue'
import Card from '@/components/ui/Card.vue'
import { useSystemBootstrap } from '@/composables/useSystemBootstrap'

const { bootstrap, errorMessage, health, isLoading } = useSystemBootstrap()

const modules = computed(() => bootstrap.value?.modules ?? [])
const workspaceCount = computed(() => modules.value.length)
const roleCoverageCount = computed(() => new Set(modules.value.map((module) => module.primaryRole)).size)
</script>

<template>
  <div class="grid gap-5">
    <SystemStatusPanel
      :bootstrap="bootstrap"
      :health="health"
      :is-loading="isLoading"
      :error-message="errorMessage"
    />

    <section class="grid gap-5 xl:grid-cols-[1.4fr_0.8fr]">
      <div class="grid gap-4">
        <div class="grid gap-2">
          <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Workspace map</p>
          <div class="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 class="text-2xl md:text-3xl">Workspace overview</h2>
              <p class="mt-2 max-w-2xl text-sm leading-6 text-[color:var(--foreground-soft)] md:text-base">
                Open role-based workspaces for daily operations across inventory traceability, customer orders, billing cycles, and governance controls.
              </p>
            </div>

            <div class="flex flex-wrap gap-2">
              <Badge variant="accent">{{ workspaceCount }} workspaces</Badge>
              <Badge>{{ roleCoverageCount }} operating roles</Badge>
            </div>
          </div>
        </div>

        <WorkspaceGrid :modules="modules" />
      </div>

      <Card class="grid gap-5 p-6">
        <div class="space-y-3">
          <Badge variant="accent">Operations focus</Badge>
          <div>
            <h3 class="text-2xl">Use one console for warehouse, customer service, billing, and governance workflows.</h3>
            <p class="mt-2 text-sm leading-6 text-[color:var(--foreground-soft)]">
              Each workspace surfaces live backend records so operators can coordinate inventory movements, customer commitments, collections, and audit reviews without switching systems.
            </p>
          </div>
        </div>

        <div class="grid gap-3">
          <article class="rounded-[22px] border border-[color:var(--outline)] bg-white/80 p-4">
            <div class="flex items-center gap-3">
              <CheckCircle2 class="size-5 text-[color:var(--accent-strong)]" />
              <div>
                <p class="text-sm font-semibold">Inventory and order continuity</p>
                <p class="text-sm text-[color:var(--foreground-soft)]">Track non-negative inventory balances and progress orders from intake through fulfillment with policy guardrails.</p>
              </div>
            </div>
          </article>

          <article class="rounded-[22px] border border-[color:var(--outline)] bg-white/80 p-4">
            <div class="flex items-center gap-3">
              <ShieldEllipsis class="size-5 text-[color:var(--primary)]" />
              <div>
                <p class="text-sm font-semibold">Operational constraints</p>
                <p class="text-sm text-[color:var(--foreground-soft)]">Signed writes, CSRF checks, role-based access control, and short-lived sessions protect sensitive operations.</p>
              </div>
            </div>
          </article>

          <article class="rounded-[22px] border border-[color:var(--outline)] bg-white/80 p-4">
            <div class="flex items-center gap-3">
              <Clock3 class="size-5 text-[color:var(--primary)]" />
              <div>
                <p class="text-sm font-semibold">Scheduled operational cadence</p>
                <p class="text-sm text-[color:var(--foreground-soft)]">Monitor daily inventory snapshots, monthly billing generation, and penalty evaluations from governance dashboards.</p>
              </div>
            </div>
          </article>
        </div>
      </Card>
    </section>
  </div>
</template>

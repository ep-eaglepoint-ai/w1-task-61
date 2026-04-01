<script setup lang="ts">
import type { UserSummary } from '@leaseops/shared'

import Badge from '@/components/ui/Badge.vue'
import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'

defineProps<{
  users: UserSummary[]
}>()

const emit = defineEmits<{
  resetMfa: [userId: string]
}>()
</script>

<template>
  <Card class="p-6">
    <div class="space-y-4">
      <div>
        <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">User directory</p>
        <h3 class="mt-2 text-2xl">Managed users</h3>
      </div>

      <div class="grid gap-3">
        <article
          v-for="user in users"
          :key="user.id"
          class="rounded-[22px] border border-[color:var(--outline)] bg-white/80 p-4"
        >
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="font-semibold">{{ user.display_name }}</p>
              <p class="text-sm text-[color:var(--foreground-soft)]">{{ user.username }} · {{ user.email }}</p>
            </div>
            <Badge variant="subtle">{{ user.status }}</Badge>
          </div>
          <div class="mt-3 flex flex-wrap gap-2">
            <Badge v-for="role in user.roles" :key="role" variant="accent">{{ role.replaceAll('_', ' ') }}</Badge>
            <Badge :variant="user.require_mfa ? 'accent' : 'default'">{{ user.require_mfa ? 'MFA required' : 'MFA optional' }}</Badge>
            <Badge :variant="user.mfa_enrolled ? 'subtle' : 'default'">{{ user.mfa_enrolled ? 'MFA enrolled' : 'MFA not enrolled' }}</Badge>
          </div>
          <div class="mt-3 flex justify-end">
            <Button size="sm" variant="secondary" @click="emit('resetMfa', user.id)">Reset MFA</Button>
          </div>
        </article>
      </div>
    </div>
  </Card>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router'

import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'
</script>

<template>
  <Card class="p-8">
    <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Forbidden</p>
    <h2 class="mt-3 text-3xl">This workspace is not available to the current account.</h2>
    <p class="mt-3 max-w-2xl text-sm leading-6 text-[color:var(--foreground-soft)]">
      Route-level guards blocked this navigation before any protected workspace data was rendered.
    </p>
    <div class="mt-6">
      <RouterLink :to="{ name: 'dashboard' }">
        <Button>Return to dashboard</Button>
      </RouterLink>
    </div>
  </Card>
</template>

<script setup lang="ts">
defineProps<{
  description: string
  title: string
}>()
</script>

<template>
  <section class="rounded-[28px] border border-[color:var(--outline)] bg-white/82 p-6 shadow-[0_24px_54px_rgba(20,44,70,0.08)]">
    <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Loading workspace</p>
    <h2 class="mt-3 text-2xl">{{ title }}</h2>
    <p class="mt-2 text-sm text-[color:var(--foreground-soft)]">{{ description }}</p>
  </section>
</template>

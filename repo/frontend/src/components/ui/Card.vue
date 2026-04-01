<script setup lang="ts">
import { computed } from 'vue'

import { cn } from '@/lib/cn'

const props = withDefaults(
  defineProps<{
    class?: string
    tone?: 'default' | 'strong'
  }>(),
  {
    class: '',
    tone: 'default',
  },
)

const classes = computed(() =>
  cn(
    'rounded-[28px] border border-[color:var(--outline)] shadow-[0_24px_80px_rgba(21,45,72,0.08)] backdrop-blur-xl',
    props.tone === 'strong'
      ? 'bg-[linear-gradient(145deg,rgba(19,58,92,0.95),rgba(33,108,126,0.9))] text-white'
      : 'bg-[color:var(--surface)] text-[color:var(--foreground)]',
    props.class,
  ),
)
</script>

<template>
  <section :class="classes">
    <slot />
  </section>
</template>

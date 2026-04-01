<script setup lang="ts">
import Card from '@/components/ui/Card.vue'
import Badge from '@/components/ui/Badge.vue'

defineProps<{
  metrics: {
    publishedAnnouncements: number
    activeCampaigns: number
    publishedPapers: number
    profileScore: number
  }
}>()
</script>

<template>
  <Card class="overflow-hidden p-0">
    <div class="grid gap-0 xl:grid-cols-[1.2fr_0.8fr]">
      <div class="border-b border-[color:var(--outline)] bg-[linear-gradient(135deg,rgba(245,249,255,0.94),rgba(227,235,252,0.74))] p-6 md:p-7 xl:border-b-0 xl:border-r">
        <div class="space-y-4">
          <div class="flex flex-wrap items-center gap-3">
            <Badge variant="accent">Operations enablement</Badge>
            <p class="text-xs uppercase tracking-[0.2em] text-[color:var(--foreground-muted)]">Operations enablement</p>
          </div>
          <div>
            <h2 class="text-3xl md:text-4xl">Manage announcements, campaigns, training content, and profile-completion prompts.</h2>
            <p class="mt-3 max-w-3xl text-sm leading-6 text-[color:var(--foreground-soft)] md:text-base">
              Publish internal communications, maintain campaign targeting, curate training materials, and track profile score compliance from backend-backed records.
            </p>
          </div>
        </div>
      </div>
      <div class="grid gap-3 bg-[rgba(35,53,94,0.96)] p-6 text-white md:grid-cols-4 xl:grid-cols-1 xl:p-7">
        <article class="rounded-[22px] border border-white/10 bg-white/8 p-4"><p class="text-xs uppercase tracking-[0.18em] text-white/60">Published announcements</p><p class="mt-2 text-3xl font-semibold">{{ metrics.publishedAnnouncements }}</p></article>
        <article class="rounded-[22px] border border-white/10 bg-white/8 p-4"><p class="text-xs uppercase tracking-[0.18em] text-white/60">Active campaigns</p><p class="mt-2 text-3xl font-semibold">{{ metrics.activeCampaigns }}</p></article>
        <article class="rounded-[22px] border border-white/10 bg-white/8 p-4"><p class="text-xs uppercase tracking-[0.18em] text-white/60">Published papers</p><p class="mt-2 text-3xl font-semibold">{{ metrics.publishedPapers }}</p></article>
        <article class="rounded-[22px] border border-white/10 bg-white/8 p-4"><p class="text-xs uppercase tracking-[0.18em] text-white/60">Profile score</p><p class="mt-2 text-3xl font-semibold">{{ metrics.profileScore }}%</p></article>
      </div>
    </div>
  </Card>
</template>

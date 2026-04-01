<script setup lang="ts">
import type { AnnouncementCreatePayload, AnnouncementSummary, AppRole, CampaignCreatePayload, CampaignSummary, PersonaSummary, TagSummary } from '@leaseops/shared'
import { reactive } from 'vue'

import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'

const roleOptions: Array<{ value: AppRole; label: string }> = [
  { value: 'administrator', label: 'Administrator' },
  { value: 'operations_manager', label: 'Operations Manager' },
  { value: 'billing_specialist', label: 'Billing Specialist' },
  { value: 'customer_service_agent', label: 'Customer Service Agent' },
  { value: 'warehouse_clerk', label: 'Warehouse Clerk' },
  { value: 'auditor', label: 'Auditor' },
]

const props = defineProps<{
  announcements: AnnouncementSummary[]
  campaigns: CampaignSummary[]
  tags: TagSummary[]
  personas: PersonaSummary[]
  errorMessage: string
  isSubmitting: boolean
  canManageTargeting: boolean
  canPublish: boolean
}>()

const emit = defineEmits<{
  createAnnouncement: [payload: AnnouncementCreatePayload]
  createCampaign: [payload: CampaignCreatePayload]
  createTag: [payload: { name: string }]
  createPersona: [payload: { name: string; description: string }]
}>()

const tagForm = reactive({ name: '' })
const personaForm = reactive({ name: '', description: '' })
const announcement = reactive<AnnouncementCreatePayload>({
  title: '',
  body: '',
  target_roles: ['customer_service_agent'],
  target_tag_ids: [],
  target_persona_ids: [],
  starts_at: '',
  ends_at: '',
})
const campaign = reactive<CampaignCreatePayload>({
  name: '',
  summary: '',
  target_roles: ['operations_manager'],
  target_tag_ids: [],
  target_persona_ids: [],
  starts_at: '',
  ends_at: '',
})

function toIso(value?: string) {
  return value ? new Date(value).toISOString() : undefined
}

function submitAnnouncement() {
  emit('createAnnouncement', {
    title: announcement.title,
    body: announcement.body,
    target_roles: announcement.target_roles,
    target_tag_ids: announcement.target_tag_ids,
    target_persona_ids: announcement.target_persona_ids,
    starts_at: toIso(announcement.starts_at),
    ends_at: toIso(announcement.ends_at),
  })
}

function submitCampaign() {
  emit('createCampaign', {
    name: campaign.name,
    summary: campaign.summary,
    target_roles: campaign.target_roles,
    target_tag_ids: campaign.target_tag_ids,
    target_persona_ids: campaign.target_persona_ids,
    starts_at: toIso(campaign.starts_at),
    ends_at: toIso(campaign.ends_at),
  })
}

function submitTag() {
  emit('createTag', { name: tagForm.name })
}

function submitPersona() {
  emit('createPersona', { name: personaForm.name, description: personaForm.description })
}

function resolveNames(ids: string[], collection: Array<{ id: string; name: string }>) {
  return ids.map((id) => collection.find((item) => item.id === id)?.name ?? id)
}

function formatWindow(startsAt: string | null, endsAt: string | null) {
  if (!startsAt && !endsAt) return 'Always visible'
  if (startsAt && endsAt) return `${startsAt} → ${endsAt}`
  return startsAt ? `Starts ${startsAt}` : `Ends ${endsAt}`
}
</script>

<template>
  <section class="grid gap-5">
    <Card class="p-6 md:p-7">
      <div class="grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
        <div class="space-y-4">
          <div>
            <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Audience registry</p>
            <h3 class="mt-2 text-2xl">Keep tags and personas backend-backed</h3>
            <p class="mt-2 text-sm text-[color:var(--foreground-soft)]">Announcements and campaigns can now target roles, tags, personas, and explicit publication windows.</p>
          </div>
          <div class="grid gap-3 md:grid-cols-2">
            <div class="rounded-[24px] border border-[color:var(--outline)] bg-white/82 p-4">
              <div class="flex items-center justify-between gap-3">
                <div>
                  <p class="text-xs uppercase tracking-[0.16em] text-[color:var(--foreground-muted)]">Tags</p>
                  <p class="mt-1 text-sm text-[color:var(--foreground-soft)]">Operational slices like priority lanes and shifts.</p>
                </div>
                <span class="rounded-full bg-[rgba(21,45,72,0.08)] px-3 py-1 text-xs font-semibold">{{ tags.length }}</span>
              </div>
              <form v-if="canManageTargeting" class="mt-4 flex gap-2" @submit.prevent="submitTag">
                <input v-model="tagForm.name" class="h-11 min-w-0 flex-1 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="tag-name" placeholder="high-priority" type="text" />
                <Button :disabled="isSubmitting" size="sm" type="submit">Add</Button>
              </form>
              <div class="mt-4 flex flex-wrap gap-2">
                <span v-for="tag in tags" :key="tag.id" class="rounded-full bg-[rgba(35,53,94,0.08)] px-3 py-1 text-xs font-semibold text-[color:var(--foreground)]">{{ tag.name }}</span>
              </div>
            </div>

            <div class="rounded-[24px] border border-[color:var(--outline)] bg-white/82 p-4">
              <div class="flex items-center justify-between gap-3">
                <div>
                  <p class="text-xs uppercase tracking-[0.16em] text-[color:var(--foreground-muted)]">Personas</p>
                  <p class="mt-1 text-sm text-[color:var(--foreground-soft)]">Role-adjacent audience definitions for enablement content.</p>
                </div>
                <span class="rounded-full bg-[rgba(21,45,72,0.08)] px-3 py-1 text-xs font-semibold">{{ personas.length }}</span>
              </div>
              <form v-if="canManageTargeting" class="mt-4 grid gap-2" @submit.prevent="submitPersona">
                <input v-model="personaForm.name" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="persona-name" placeholder="Dispatch Coordinator" type="text" />
                <textarea v-model="personaForm.description" class="min-h-20 rounded-[22px] border border-[color:var(--outline)] bg-white px-4 py-3 outline-none transition focus:border-[color:var(--primary)]" name="persona-description" placeholder="Coordinates same-day transfer and escalation tasks…" />
                <Button :disabled="isSubmitting" size="sm" type="submit" variant="secondary">Add persona</Button>
              </form>
              <div class="mt-4 space-y-2">
                <article v-for="persona in personas" :key="persona.id" class="rounded-[18px] border border-[color:var(--outline)] bg-white px-3 py-2 text-sm">
                  <p class="font-semibold text-[color:var(--foreground)]">{{ persona.name }}</p>
                  <p class="mt-1 text-[color:var(--foreground-soft)]">{{ persona.description }}</p>
                </article>
              </div>
            </div>
          </div>
        </div>

        <div class="rounded-[24px] border border-dashed border-[color:var(--outline)] bg-[rgba(35,53,94,0.04)] p-5">
          <p class="text-xs uppercase tracking-[0.16em] text-[color:var(--foreground-muted)]">Targeting preview</p>
          <div class="mt-3 grid gap-3 md:grid-cols-3">
            <div>
              <p class="text-sm font-semibold text-[color:var(--foreground)]">Role targeting</p>
              <p class="mt-1 text-sm text-[color:var(--foreground-soft)]">Use one or many operational roles for broad distribution.</p>
            </div>
            <div>
              <p class="text-sm font-semibold text-[color:var(--foreground)]">Tag targeting</p>
              <p class="mt-1 text-sm text-[color:var(--foreground-soft)]">Layer on tags to capture shift, priority, or program cohorts.</p>
            </div>
            <div>
              <p class="text-sm font-semibold text-[color:var(--foreground)]">Publication windows</p>
              <p class="mt-1 text-sm text-[color:var(--foreground-soft)]">Explicit start and end timestamps keep temporary pushes contained.</p>
            </div>
          </div>
        </div>
      </div>
    </Card>

    <section class="grid gap-5 xl:grid-cols-2">
      <Card class="p-6 md:p-7">
        <div class="space-y-4">
          <div>
            <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Announcements</p>
            <h3 class="mt-2 text-2xl">Publish internal notices</h3>
          </div>
          <form class="grid gap-3" @submit.prevent="submitAnnouncement">
            <input v-model="announcement.title" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="announcement-title" placeholder="Warehouse Transfer Cutoff" type="text" />
            <textarea v-model="announcement.body" class="min-h-24 rounded-[22px] border border-[color:var(--outline)] bg-white px-4 py-3 outline-none transition focus:border-[color:var(--primary)]" name="announcement-body" placeholder="Submit same-day transfer requests before 4:00 PM…" />

            <div class="grid gap-3 rounded-[24px] border border-[color:var(--outline)] bg-[rgba(35,53,94,0.03)] p-4">
              <div>
                <p class="text-sm font-semibold text-[color:var(--foreground)]">Audience targeting</p>
                <p class="mt-1 text-sm text-[color:var(--foreground-soft)]">Choose one or more roles, tags, and personas.</p>
              </div>
              <div class="grid gap-3 md:grid-cols-3">
                <label v-for="role in roleOptions" :key="role.value" class="flex items-center gap-2 text-sm text-[color:var(--foreground-soft)]">
                  <input v-model="announcement.target_roles" :value="role.value" name="announcement-role" type="checkbox" />
                  <span>{{ role.label }}</span>
                </label>
              </div>
              <div class="grid gap-3 md:grid-cols-2">
                <div>
                  <p class="mb-2 text-xs uppercase tracking-[0.16em] text-[color:var(--foreground-muted)]">Tags</p>
                  <label v-for="tag in tags" :key="tag.id" class="mb-2 flex items-center gap-2 text-sm text-[color:var(--foreground-soft)]">
                    <input v-model="announcement.target_tag_ids" :value="tag.id" name="announcement-tag" type="checkbox" />
                    <span>{{ tag.name }}</span>
                  </label>
                </div>
                <div>
                  <p class="mb-2 text-xs uppercase tracking-[0.16em] text-[color:var(--foreground-muted)]">Personas</p>
                  <label v-for="persona in personas" :key="persona.id" class="mb-2 flex items-center gap-2 text-sm text-[color:var(--foreground-soft)]">
                    <input v-model="announcement.target_persona_ids" :value="persona.id" name="announcement-persona" type="checkbox" />
                    <span>{{ persona.name }}</span>
                  </label>
                </div>
              </div>
            </div>

            <div class="grid gap-3 md:grid-cols-2">
              <input v-model="announcement.starts_at" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="announcement-start" type="datetime-local" />
              <input v-model="announcement.ends_at" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="announcement-end" type="datetime-local" />
            </div>
            <Button :disabled="isSubmitting || !canPublish" type="submit">Publish announcement</Button>
          </form>
          <div class="max-h-[300px] space-y-2 overflow-y-auto pr-1">
            <article v-for="item in announcements" :key="item.id" class="rounded-[18px] border border-[color:var(--outline)] bg-white/82 px-3 py-3 text-sm text-[color:var(--foreground-soft)]">
              <p class="font-semibold text-[color:var(--foreground)]">{{ item.title }}</p>
              <p class="mt-1">{{ item.body }}</p>
              <p class="mt-2 text-xs uppercase tracking-[0.16em] text-[color:var(--foreground-muted)]">{{ formatWindow(item.starts_at, item.ends_at) }}</p>
              <p class="mt-2">Roles: {{ item.target_roles.join(', ') || '—' }}</p>
              <p>Tags: {{ resolveNames(item.target_tag_ids, tags).join(', ') || '—' }}</p>
              <p>Personas: {{ resolveNames(item.target_persona_ids, personas).join(', ') || '—' }}</p>
            </article>
          </div>
        </div>
      </Card>

      <Card class="p-6 md:p-7">
        <div class="space-y-4">
          <div>
            <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Campaigns</p>
            <h3 class="mt-2 text-2xl">Coordinate multi-role pushes</h3>
          </div>
          <form class="grid gap-3" @submit.prevent="submitCampaign">
            <input v-model="campaign.name" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="campaign-name" placeholder="Month-End Readiness" type="text" />
            <textarea v-model="campaign.summary" class="min-h-24 rounded-[22px] border border-[color:var(--outline)] bg-white px-4 py-3 outline-none transition focus:border-[color:var(--primary)]" name="campaign-summary" placeholder="Coordinate billing, warehouse, and follow-up tasks…" />
            <div class="grid gap-3 rounded-[24px] border border-[color:var(--outline)] bg-[rgba(35,53,94,0.03)] p-4">
              <p class="text-sm font-semibold text-[color:var(--foreground)]">Campaign targeting</p>
              <div class="grid gap-3 md:grid-cols-3">
                <label v-for="role in roleOptions" :key="`campaign-${role.value}`" class="flex items-center gap-2 text-sm text-[color:var(--foreground-soft)]">
                  <input v-model="campaign.target_roles" :value="role.value" name="campaign-role" type="checkbox" />
                  <span>{{ role.label }}</span>
                </label>
              </div>
              <div class="grid gap-3 md:grid-cols-2">
                <div>
                  <p class="mb-2 text-xs uppercase tracking-[0.16em] text-[color:var(--foreground-muted)]">Tags</p>
                  <label v-for="tag in tags" :key="`campaign-tag-${tag.id}`" class="mb-2 flex items-center gap-2 text-sm text-[color:var(--foreground-soft)]">
                    <input v-model="campaign.target_tag_ids" :value="tag.id" name="campaign-tag" type="checkbox" />
                    <span>{{ tag.name }}</span>
                  </label>
                </div>
                <div>
                  <p class="mb-2 text-xs uppercase tracking-[0.16em] text-[color:var(--foreground-muted)]">Personas</p>
                  <label v-for="persona in personas" :key="`campaign-persona-${persona.id}`" class="mb-2 flex items-center gap-2 text-sm text-[color:var(--foreground-soft)]">
                    <input v-model="campaign.target_persona_ids" :value="persona.id" name="campaign-persona" type="checkbox" />
                    <span>{{ persona.name }}</span>
                  </label>
                </div>
              </div>
            </div>
            <div class="grid gap-3 md:grid-cols-2">
              <input v-model="campaign.starts_at" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="campaign-start" type="datetime-local" />
              <input v-model="campaign.ends_at" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="campaign-end" type="datetime-local" />
            </div>
            <Button :disabled="isSubmitting || !canManageTargeting" type="submit" variant="secondary">Create campaign</Button>
          </form>
          <div class="max-h-[300px] space-y-2 overflow-y-auto pr-1">
            <article v-for="item in campaigns" :key="item.id" class="rounded-[18px] border border-[color:var(--outline)] bg-white/82 px-3 py-3 text-sm text-[color:var(--foreground-soft)]">
              <p class="font-semibold text-[color:var(--foreground)]">{{ item.name }}</p>
              <p class="mt-1">{{ item.summary }}</p>
              <p class="mt-2 text-xs uppercase tracking-[0.16em] text-[color:var(--foreground-muted)]">{{ formatWindow(item.starts_at, item.ends_at) }}</p>
              <p class="mt-2">Roles: {{ item.target_roles.join(', ') || '—' }}</p>
              <p>Tags: {{ resolveNames(item.target_tag_ids, tags).join(', ') || '—' }}</p>
              <p>Personas: {{ resolveNames(item.target_persona_ids, personas).join(', ') || '—' }}</p>
            </article>
          </div>
          <p v-if="errorMessage" class="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#8a3a2a]">{{ errorMessage }}</p>
        </div>
      </Card>
    </section>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed } from 'vue'

import CommunicationsPanel from '@/components/operations/CommunicationsPanel.vue'
import OperationsSummaryPanel from '@/components/operations/OperationsSummaryPanel.vue'
import ProfileCompletenessPanel from '@/components/operations/ProfileCompletenessPanel.vue'
import TrainingPanel from '@/components/operations/TrainingPanel.vue'
import { useAuthStore } from '@/stores/auth'
import { useOperationsStore } from '@/stores/operations'

const authStore = useAuthStore()
const operationsStore = useOperationsStore()
const { actionState, announcements, campaigns, isLoading, metrics, operationsError, papers, personas, profileCompleteness, questions, tags } = storeToRefs(operationsStore)

const permissions = computed(() => ({
  canPublish: authStore.hasPermission('operations.publish'),
  canManageTargeting: authStore.hasPermission('operations.manage_targeting'),
  canManageTraining: authStore.hasPermission('training.manage'),
}))

</script>

<template>
  <div class="grid gap-5">
    <OperationsSummaryPanel :metrics="metrics" />
    <CommunicationsPanel
      v-if="permissions.canPublish || permissions.canManageTargeting"
      :announcements="announcements"
      :campaigns="campaigns"
      :can-manage-targeting="permissions.canManageTargeting"
      :can-publish="permissions.canPublish"
      :error-message="operationsError"
      :is-submitting="actionState === 'submitting'"
      :personas="personas"
      :tags="tags"
      @create-announcement="operationsStore.createAnnouncementItem"
      @create-campaign="operationsStore.createCampaignItem"
      @create-persona="operationsStore.createPersonaItem"
      @create-tag="operationsStore.createTagItem"
    />
    <section class="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
      <TrainingPanel
        :can-manage-training="permissions.canManageTraining"
        :questions="questions"
        :papers="papers"
        :error-message="operationsError"
        :is-submitting="actionState === 'submitting'"
        @create-paper="operationsStore.createPaperItem"
        @create-question="operationsStore.createQuestionItem"
      />
      <ProfileCompletenessPanel :profile-completeness="profileCompleteness" />
    </section>
    <p v-if="isLoading" class="text-sm text-[color:var(--foreground-soft)]">Loading operations workspace…</p>
  </div>
</template>

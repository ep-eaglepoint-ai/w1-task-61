import type {
  AnnouncementCreatePayload,
  AnnouncementSummary,
  CampaignCreatePayload,
  CampaignSummary,
  PersonaCreatePayload,
  PersonaSummary,
  ProfileCompletenessSummary,
  QuestionCreatePayload,
  QuestionSummary,
  TagCreatePayload,
  TagSummary,
  TestPaperCreatePayload,
  TestPaperSummary,
} from '@leaseops/shared'
import { defineStore } from 'pinia'
import { computed, shallowRef } from 'vue'

import { getJson, requestJson } from '@/lib/api'
import { useAuthStore } from '@/stores/auth'

export const useOperationsStore = defineStore('operations', () => {
  const authStore = useAuthStore()

  async function readScoped<T>(
    allowed: boolean,
    loader: () => Promise<T>,
    fallback: T,
    context: string,
  ): Promise<T> {
    if (!allowed) {
      return fallback
    }

    try {
      return await loader()
    } catch (error) {
      const message = error instanceof Error ? error.message : `Unable to load ${context}.`
      operationsError.value = operationsError.value ? `${operationsError.value} ${message}` : message
      return fallback
    }
  }

  const announcements = shallowRef<AnnouncementSummary[]>([])
  const campaigns = shallowRef<CampaignSummary[]>([])
  const personas = shallowRef<PersonaSummary[]>([])
  const questions = shallowRef<QuestionSummary[]>([])
  const papers = shallowRef<TestPaperSummary[]>([])
  const profileCompleteness = shallowRef<ProfileCompletenessSummary | null>(null)
  const tags = shallowRef<TagSummary[]>([])
  const operationsError = shallowRef('')
  const isLoading = shallowRef(false)
  const actionState = shallowRef<'idle' | 'submitting'>('idle')

  const metrics = computed(() => ({
    publishedAnnouncements: announcements.value.filter((item) => item.status === 'published').length,
    activeCampaigns: campaigns.value.filter((item) => item.status === 'active').length,
    publishedPapers: papers.value.filter((item) => item.status === 'published').length,
    profileScore: profileCompleteness.value?.score_percent ?? 0,
  }))

  function resetState() {
    announcements.value = []
    campaigns.value = []
    personas.value = []
    questions.value = []
    papers.value = []
    profileCompleteness.value = null
    tags.value = []
    operationsError.value = ''
    isLoading.value = false
    actionState.value = 'idle'
  }

  async function loadWorkspaceData() {
    if (!authStore.accessToken) return
    isLoading.value = true
    operationsError.value = ''
    const canReadTraining = authStore.hasPermission('training.read')
    try {
      const [announcementData, campaignData, tagData, personaData, questionData, paperData, profileData] = await Promise.all([
        readScoped(canReadTraining, () => getJson<AnnouncementSummary[]>('/api/v1/operations/announcements', { accessToken: authStore.accessToken }), [], 'announcements'),
        readScoped(canReadTraining, () => getJson<CampaignSummary[]>('/api/v1/operations/campaigns', { accessToken: authStore.accessToken }), [], 'campaigns'),
        readScoped(canReadTraining, () => getJson<TagSummary[]>('/api/v1/operations/tags', { accessToken: authStore.accessToken }), [], 'tags'),
        readScoped(canReadTraining, () => getJson<PersonaSummary[]>('/api/v1/operations/personas', { accessToken: authStore.accessToken }), [], 'personas'),
        readScoped(canReadTraining, () => getJson<QuestionSummary[]>('/api/v1/operations/questions', { accessToken: authStore.accessToken }), [], 'questions'),
        readScoped(canReadTraining, () => getJson<TestPaperSummary[]>('/api/v1/operations/test-papers', { accessToken: authStore.accessToken }), [], 'test papers'),
        readScoped(canReadTraining, () => getJson<ProfileCompletenessSummary>('/api/v1/operations/profile-completeness', { accessToken: authStore.accessToken }), null, 'profile completeness'),
      ])
      announcements.value = announcementData
      campaigns.value = campaignData
      tags.value = tagData
      personas.value = personaData
      questions.value = questionData
      papers.value = paperData
      profileCompleteness.value = profileData
    } finally {
      isLoading.value = false
    }
  }

  async function submitAction<T>(path: string, body: unknown) {
    if (!authStore.accessToken || !authStore.csrfToken) return null
    actionState.value = 'submitting'
    operationsError.value = ''
    try {
      return await requestJson<T>(path, {
        method: 'POST',
        accessToken: authStore.accessToken,
        csrfToken: authStore.csrfToken,
        signed: true,
        body,
      })
    } catch (error) {
      operationsError.value = error instanceof Error ? error.message : 'Unable to complete the operations action.'
      return null
    } finally {
      actionState.value = 'idle'
    }
  }

  async function createAnnouncementItem(payload: AnnouncementCreatePayload) {
    const result = await submitAction<AnnouncementSummary[]>('/api/v1/operations/announcements', payload)
    if (result) announcements.value = result
  }

  async function createCampaignItem(payload: CampaignCreatePayload) {
    const result = await submitAction<CampaignSummary[]>('/api/v1/operations/campaigns', payload)
    if (result) campaigns.value = result
  }

  async function createQuestionItem(payload: QuestionCreatePayload) {
    const result = await submitAction<QuestionSummary[]>('/api/v1/operations/questions', payload)
    if (result) questions.value = result
  }

  async function createTagItem(payload: TagCreatePayload) {
    const result = await submitAction<TagSummary[]>('/api/v1/operations/tags', payload)
    if (result) tags.value = result
  }

  async function createPersonaItem(payload: PersonaCreatePayload) {
    const result = await submitAction<PersonaSummary[]>('/api/v1/operations/personas', payload)
    if (result) personas.value = result
  }

  async function createPaperItem(payload: TestPaperCreatePayload) {
    const result = await submitAction<TestPaperSummary[]>('/api/v1/operations/test-papers', payload)
    if (result) papers.value = result
  }

  return {
    actionState,
    announcements,
    campaigns,
    createAnnouncementItem,
    createCampaignItem,
    createPersonaItem,
    createPaperItem,
    createQuestionItem,
    createTagItem,
    isLoading,
    loadWorkspaceData,
    metrics,
    operationsError,
    papers,
    personas,
    profileCompleteness,
    questions,
    resetState,
    tags,
  }
})

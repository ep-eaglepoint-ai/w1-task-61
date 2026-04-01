import type { BootstrapPayload, HealthPayload } from '@leaseops/shared'
import { computed, onMounted, shallowRef } from 'vue'

import { getJson } from '@/lib/api'
import { useAppMetaStore } from '@/stores/appMeta'

export function useSystemBootstrap() {
  const appMetaStore = useAppMetaStore()
  const bootstrap = shallowRef<BootstrapPayload | null>(null)
  const health = shallowRef<HealthPayload | null>(null)
  const isLoading = shallowRef(true)
  const errorMessage = shallowRef('')

  const hasError = computed(() => errorMessage.value.length > 0)

  async function load() {
    isLoading.value = true
    errorMessage.value = ''

    try {
      const [bootstrapPayload, healthPayload] = await Promise.all([
        getJson<BootstrapPayload>('/api/v1/system/bootstrap'),
        getJson<HealthPayload>('/api/v1/health'),
      ])

      bootstrap.value = bootstrapPayload
      health.value = healthPayload
      appMetaStore.setMeta({
        appName: bootstrapPayload.app_name,
        environment: bootstrapPayload.environment,
        version: bootstrapPayload.version,
      })
    } catch (error) {
      errorMessage.value = error instanceof Error ? error.message : 'Unable to reach the LeaseOps backend.'
    } finally {
      isLoading.value = false
    }
  }

  onMounted(load)

  return {
    bootstrap,
    health,
    isLoading,
    hasError,
    errorMessage,
    reload: load,
  }
}

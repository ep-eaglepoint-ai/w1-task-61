import { defineStore } from 'pinia'
import { computed, shallowRef } from 'vue'

export const useAppMetaStore = defineStore('appMeta', () => {
  const appName = shallowRef('LeaseOps Inventory & Billing Management Suite')
  const environment = shallowRef('loading')
  const version = shallowRef('0.0.0')

  const environmentLabel = computed(() => environment.value.toUpperCase())

  function setMeta(input: { appName: string; environment: string; version: string }) {
    appName.value = input.appName
    environment.value = input.environment
    version.value = input.version
  }

  return {
    appName,
    environment,
    version,
    environmentLabel,
    setMeta,
  }
})

<script setup lang="ts">
import type {
  DataCleansingRunSummary,
  EnvironmentFieldKey,
  EnvironmentMappingProfileCreatePayload,
  EnvironmentMappingProfileSummary,
  EnvironmentRecordSummary,
  MissingValueStrategy,
} from '@leaseops/shared'
import { computed, reactive, shallowRef } from 'vue'

import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'

const props = defineProps<{
  cleansingRuns: DataCleansingRunSummary[]
  environmentRecords: EnvironmentRecordSummary[]
  errorMessage: string
  isSubmitting: boolean
  mappingProfiles: EnvironmentMappingProfileSummary[]
}>()

const emit = defineEmits<{
  createMappingProfile: [payload: EnvironmentMappingProfileCreatePayload]
  runImport: [payload: { label: string; mapping_profile_id: string; source_timezone?: string; rows: Array<Record<string, string | number | null>> }]
}>()

const profileFieldKeys: EnvironmentFieldKey[] = ['warehouse_name', 'recorded_at', 'temperature', 'humidity_pct', 'wind_speed', 'precipitation']
const missingStrategies: Array<{ value: MissingValueStrategy; label: string }> = [
  { value: 'fill_zero_precipitation', label: 'Fill missing precipitation with zero' },
  { value: 'flag_invalid', label: 'Flag missing values as invalid' },
]

const mappingProfileForm = reactive<EnvironmentMappingProfileCreatePayload>({
  name: 'NOAA import (imperial)',
  source_timezone: 'America/Chicago',
  temperature_unit: 'f',
  wind_speed_unit: 'mph',
  precipitation_unit: 'in',
  missing_value_strategy: 'fill_zero_precipitation',
  field_mapping: {
    warehouse_name: 'site_name',
    recorded_at: 'observed_local',
    temperature: 'temp_f',
    humidity_pct: 'humidity_pct',
    wind_speed: 'wind_mph',
    precipitation: 'rain_in',
  },
})

const importForm = reactive({
  label: 'Warehouse climate batch',
  mapping_profile_id: '',
  source_timezone: '',
  rows_json:
    '[\n  {"site_name":"Main Warehouse","observed_local":"2026-04-01T10:00:00","temp_f":71.6,"humidity_pct":55.0,"wind_mph":4.5,"rain_in":0.02},\n  {"site_name":"Overflow Warehouse","observed_local":"2026-04-01T11:00:00","temp_f":88.0,"humidity_pct":44.0,"wind_mph":null,"rain_in":null}\n]',
})
const localError = shallowRef('')

const selectedProfile = computed(() => props.mappingProfiles.find((profile) => profile.id === importForm.mapping_profile_id) ?? null)

function submitProfile() {
  emit('createMappingProfile', {
    name: mappingProfileForm.name,
    source_timezone: mappingProfileForm.source_timezone,
    temperature_unit: mappingProfileForm.temperature_unit,
    wind_speed_unit: mappingProfileForm.wind_speed_unit,
    precipitation_unit: mappingProfileForm.precipitation_unit,
    missing_value_strategy: mappingProfileForm.missing_value_strategy,
    field_mapping: { ...mappingProfileForm.field_mapping },
  })
}

function submitImport() {
  try {
    localError.value = ''
    const rows = JSON.parse(importForm.rows_json) as Array<Record<string, string | number | null>>
    emit('runImport', {
      label: importForm.label,
      mapping_profile_id: importForm.mapping_profile_id,
      source_timezone: importForm.source_timezone || undefined,
      rows,
    })
  } catch {
    localError.value = 'Environment rows JSON must be valid before import.'
  }
}
</script>

<template>
  <section class="grid gap-5 xl:grid-cols-[1.05fr_0.95fr]">
    <div class="grid gap-5">
      <Card class="p-6 md:p-7">
        <div class="space-y-4">
          <div>
            <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Mapping profiles</p>
            <h3 class="mt-2 text-2xl">Define source mappings and unit policy</h3>
            <p class="mt-2 text-sm text-[color:var(--foreground-soft)]">Profiles declare source timezone, field mapping, unit conversion, and missing-value handling.</p>
          </div>
          <form class="grid gap-3" @submit.prevent="submitProfile">
            <input v-model="mappingProfileForm.name" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="mapping-profile-name" type="text" />
            <div class="grid gap-3 md:grid-cols-2">
              <input v-model="mappingProfileForm.source_timezone" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="mapping-profile-timezone" type="text" />
              <select v-model="mappingProfileForm.missing_value_strategy" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="missing-value-strategy">
                <option v-for="strategy in missingStrategies" :key="strategy.value" :value="strategy.value">{{ strategy.label }}</option>
              </select>
            </div>
            <div class="grid gap-3 md:grid-cols-3">
              <select v-model="mappingProfileForm.temperature_unit" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="temperature-unit">
                <option value="c">Celsius</option>
                <option value="f">Fahrenheit</option>
              </select>
              <select v-model="mappingProfileForm.wind_speed_unit" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="wind-speed-unit">
                <option value="mps">m/s</option>
                <option value="kph">km/h</option>
                <option value="mph">mph</option>
              </select>
              <select v-model="mappingProfileForm.precipitation_unit" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="precipitation-unit">
                <option value="mm">mm</option>
                <option value="in">inches</option>
              </select>
            </div>
            <div class="grid gap-3 rounded-[24px] border border-[color:var(--outline)] bg-[rgba(61,38,77,0.03)] p-4 md:grid-cols-2">
              <div v-for="fieldKey in profileFieldKeys" :key="fieldKey" class="grid gap-1">
                <label class="text-xs uppercase tracking-[0.16em] text-[color:var(--foreground-muted)]">{{ fieldKey }}</label>
                <input v-model="mappingProfileForm.field_mapping[fieldKey]" class="h-10 rounded-2xl border border-[color:var(--outline)] bg-white px-3 outline-none transition focus:border-[color:var(--primary)]" :name="`field-mapping-${fieldKey}`" type="text" />
              </div>
            </div>
            <Button :disabled="isSubmitting" type="submit">Save mapping profile</Button>
          </form>
          <div class="max-h-[220px] space-y-2 overflow-y-auto pr-1">
            <article v-for="profile in mappingProfiles" :key="profile.id" class="rounded-[18px] border border-[color:var(--outline)] bg-white/82 px-3 py-3 text-sm text-[color:var(--foreground-soft)]">
              <p class="font-semibold text-[color:var(--foreground)]">{{ profile.name }}</p>
              <p class="mt-1">{{ profile.source_timezone }} · {{ profile.temperature_unit.toUpperCase() }} / {{ profile.wind_speed_unit }} / {{ profile.precipitation_unit }}</p>
              <p class="mt-1">{{ profile.missing_value_strategy }}</p>
            </article>
          </div>
        </div>
      </Card>

      <Card class="p-6 md:p-7">
        <div class="space-y-4">
          <div>
            <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Data cleansing</p>
            <h3 class="mt-2 text-2xl">Normalize warehouse environment records</h3>
          </div>
          <form class="grid gap-3" @submit.prevent="submitImport">
            <input v-model="importForm.label" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="cleansing-label" type="text" />
            <div class="grid gap-3 md:grid-cols-2">
              <select v-model="importForm.mapping_profile_id" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="cleansing-mapping-profile">
                <option disabled value="">Select mapping profile</option>
                <option v-for="profile in mappingProfiles" :key="profile.id" :value="profile.id">{{ profile.name }}</option>
              </select>
              <input v-model="importForm.source_timezone" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="cleansing-source-timezone" placeholder="Override source timezone (optional)" type="text" />
            </div>
            <div v-if="selectedProfile" class="rounded-[22px] border border-[color:var(--outline)] bg-[rgba(35,53,94,0.04)] px-4 py-3 text-sm text-[color:var(--foreground-soft)]">
              Using <span class="font-semibold text-[color:var(--foreground)]">{{ selectedProfile.name }}</span> with {{ selectedProfile.missing_value_strategy }} and source timezone {{ importForm.source_timezone || selectedProfile.source_timezone }}.
            </div>
            <textarea v-model="importForm.rows_json" class="min-h-44 rounded-[22px] border border-[color:var(--outline)] bg-white px-4 py-3 font-mono text-sm outline-none transition focus:border-[color:var(--primary)]" name="cleansing-rows-json" />
            <Button :disabled="isSubmitting" type="submit">Run cleansing import</Button>
          </form>
          <p v-if="localError || errorMessage" class="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#8a3a2a]">{{ localError || errorMessage }}</p>
          <div class="max-h-[220px] space-y-2 overflow-y-auto pr-1">
            <article v-for="run in cleansingRuns" :key="run.id" class="rounded-[18px] border border-[color:var(--outline)] bg-white/82 px-3 py-2 text-sm text-[color:var(--foreground-soft)]">
              <p class="font-semibold text-[color:var(--foreground)]">{{ run.label }}</p>
              <p class="mt-1">{{ run.mapping_profile_name || 'No mapping profile' }} · {{ run.source_timezone }}</p>
              <p class="mt-1">{{ run.valid_count }} valid / {{ run.invalid_count }} invalid</p>
            </article>
          </div>
        </div>
      </Card>
    </div>

    <Card class="p-6 md:p-7">
      <div class="space-y-4">
        <div>
          <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Normalized records</p>
          <h3 class="mt-2 text-2xl">Canonical environment output with quality detail</h3>
        </div>
        <div class="max-h-[760px] space-y-3 overflow-y-auto pr-1">
          <article v-for="record in environmentRecords" :key="record.id" class="rounded-[18px] border border-[color:var(--outline)] bg-white/82 px-4 py-3 text-sm text-[color:var(--foreground-soft)]">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p class="font-semibold text-[color:var(--foreground)]">{{ record.warehouse_name }}</p>
                <p class="mt-1">{{ record.recorded_at }} <span v-if="record.source_recorded_at">(source {{ record.source_recorded_at }})</span></p>
              </div>
              <span class="rounded-full bg-[rgba(21,45,72,0.08)] px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--foreground)]">{{ record.row_status }}</span>
            </div>
            <p class="mt-3">{{ record.temperature_c ?? '—' }}C / {{ record.humidity_pct ?? '—' }}% / {{ record.wind_speed_mps ?? '—' }}mps / {{ record.precipitation_mm ?? '—' }}mm</p>
            <div class="mt-3 flex flex-wrap gap-2">
              <span v-for="tag in record.quality_tags" :key="`${record.id}-${tag}`" class="rounded-full bg-[rgba(61,38,77,0.08)] px-3 py-1 text-xs font-semibold text-[color:var(--foreground)]">{{ tag }}</span>
            </div>
            <div class="mt-3 space-y-2">
              <p v-for="detail in record.quality_details" :key="`${record.id}-${detail.code}-${detail.field}`" class="rounded-[16px] border border-[color:var(--outline)] bg-[rgba(35,53,94,0.03)] px-3 py-2 text-xs leading-5">
                <span class="font-semibold uppercase tracking-[0.16em] text-[color:var(--foreground)]">{{ detail.severity }}</span>
                · {{ detail.field }} · {{ detail.message }}
              </p>
            </div>
          </article>
        </div>
      </div>
    </Card>
  </section>
</template>

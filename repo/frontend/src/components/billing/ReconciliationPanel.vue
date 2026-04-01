<script setup lang="ts">
import type { FundLedgerEntrySummary, ReconciliationRunDetail, ReconciliationRunSummary, StatementImportSummary } from '@leaseops/shared'
import { computed, reactive, shallowRef } from 'vue'

import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'

const props = defineProps<{
  errorMessage: string
  fundLedgerEntries: FundLedgerEntrySummary[]
  isSubmitting: boolean
  reconciliationRuns: ReconciliationRunSummary[]
  selectedRun: ReconciliationRunDetail | null
  statementImports: StatementImportSummary[]
}>()

const emit = defineEmits<{
  importStatement: [payload: { statement_label: string; parser_profile: string; rows: Array<{ payment_reference: string; amount_minor: number; currency: string; posted_at: string; raw_description?: string }> }]
  runReconciliation: [payload: { statement_import_id?: string }]
  selectRun: [runId: string]
}>()

const importForm = reactive({
  statement_label: '',
  parser_profile: 'wechat-standard',
  rows_json: '[\n  {"payment_reference":"WX-20260401-888","amount_minor":19440,"currency":"USD","posted_at":"2026-04-01T10:00:00Z","raw_description":"April receipt"}\n]',
  statement_import_id: '',
})
const localError = shallowRef('')
const selectedFileName = shallowRef('')

const latestImportId = computed(() => props.statementImports[0]?.id ?? '')

function normalizeStatementRows(rows: Array<Record<string, unknown>>) {
  return rows.map((row) => ({
    payment_reference: String(row.payment_reference ?? row.reference ?? '').trim(),
    amount_minor: Number(row.amount_minor ?? row.amount ?? 0),
    currency: String(row.currency ?? 'USD').trim() || 'USD',
    posted_at: String(row.posted_at ?? row.postedAt ?? row.date ?? '').trim(),
    raw_description: row.raw_description != null ? String(row.raw_description) : undefined,
  }))
}

function parseCsvText(csvText: string) {
  const [headerLine, ...lines] = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  if (!headerLine) {
    throw new Error('Statement file is empty.')
  }

  const headers = headerLine.split(',').map((column) => column.trim())
  return lines.map((line) => {
    const values = line.split(',').map((column) => column.trim())
    return headers.reduce<Record<string, string>>((record, header, index) => {
      record[header] = values[index] ?? ''
      return record
    }, {})
  })
}

async function handleFileSelection(event: Event) {
  const target = event.target as HTMLInputElement | null
  const file = target?.files?.[0]

  if (!file) {
    return
  }

  try {
    localError.value = ''
    selectedFileName.value = file.name
    const text = await file.text()
    const parsedRows = file.name.toLowerCase().endsWith('.csv')
      ? parseCsvText(text)
      : JSON.parse(text) as Array<Record<string, unknown>>

    importForm.rows_json = JSON.stringify(normalizeStatementRows(parsedRows), null, 2)

    if (!importForm.statement_label) {
      importForm.statement_label = file.name.replace(/\.[^.]+$/, '')
    }
  } catch {
    localError.value = 'Statement file must be valid CSV or JSON before import.'
  } finally {
    if (target) {
      target.value = ''
    }
  }
}

function submitImport() {
  try {
    localError.value = ''
    const rows = normalizeStatementRows(JSON.parse(importForm.rows_json) as Array<Record<string, unknown>>)
    emit('importStatement', {
      statement_label: importForm.statement_label || `WeChat import ${new Date().toISOString()}`,
      parser_profile: importForm.parser_profile,
      rows,
    })
  } catch {
    localError.value = 'Statement rows JSON must be valid before import.'
  }
}

function submitReconciliation() {
  emit('runReconciliation', {
    statement_import_id: importForm.statement_import_id || latestImportId.value || undefined,
  })
}

function formatCurrency(amount: number, currency: string) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount / 100)
}
</script>

<template>
  <section class="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
    <Card class="p-6 md:p-7">
      <div class="space-y-5">
        <div>
          <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Statement import</p>
          <h3 class="mt-2 text-2xl">Register local WeChat statement rows</h3>
          <p class="mt-2 text-sm leading-6 text-[color:var(--foreground-soft)]">
            Import a local CSV or JSON statement file, review the parsed rows, and then submit the exact structured import contract the backend supports today.
          </p>
        </div>

        <form class="grid gap-4" @submit.prevent="submitImport">
          <input v-model="importForm.statement_label" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="statement-label" placeholder="WeChat April batch" type="text" />
          <input v-model="importForm.parser_profile" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="statement-parser-profile" placeholder="wechat-standard" type="text" />
          <label class="grid gap-2 text-sm text-[color:var(--foreground-soft)]">
            <span class="font-medium text-[color:var(--foreground)]">Statement file</span>
            <input accept=".csv,.json,application/json,text/csv" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4 py-2" name="statement-file" type="file" @change="handleFileSelection" />
            <span v-if="selectedFileName">Loaded file: {{ selectedFileName }}</span>
          </label>
          <textarea v-model="importForm.rows_json" class="min-h-40 rounded-[22px] border border-[color:var(--outline)] bg-white px-4 py-3 font-mono text-sm outline-none transition focus:border-[color:var(--primary)]" name="statement-rows-json" />
          <Button :disabled="isSubmitting" type="submit">{{ isSubmitting ? 'Importing rows…' : 'Import statement rows' }}</Button>
        </form>

        <div class="grid gap-3">
          <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Known imports</p>
          <article v-for="statementImport in statementImports" :key="statementImport.id" class="rounded-[20px] border border-[color:var(--outline)] bg-white/82 px-4 py-3 text-sm text-[color:var(--foreground-soft)]">
            <p class="font-semibold text-[color:var(--foreground)]">{{ statementImport.statement_label }}</p>
            <p class="mt-1">{{ statementImport.valid_row_count }} valid / {{ statementImport.invalid_row_count }} invalid rows</p>
          </article>
        </div>

        <div v-if="localError || errorMessage" class="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#8a3a2a]">{{ localError || errorMessage }}</div>
      </div>
    </Card>

    <Card class="p-6 md:p-7">
      <div class="space-y-5">
        <div class="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Reconciliation</p>
            <h3 class="mt-2 text-2xl">Run and inspect matching results</h3>
          </div>
          <div class="flex gap-2">
            <select v-model="importForm.statement_import_id" class="h-10 rounded-2xl border border-[color:var(--outline)] bg-white px-4 outline-none transition focus:border-[color:var(--primary)]" name="reconciliation-import-id">
              <option value="">Latest import</option>
              <option v-for="statementImport in statementImports" :key="statementImport.id" :value="statementImport.id">
                {{ statementImport.statement_label }}
              </option>
            </select>
            <Button :disabled="isSubmitting" variant="secondary" @click="submitReconciliation">Run reconciliation</Button>
          </div>
        </div>

        <div class="grid gap-3">
          <article v-for="run in reconciliationRuns" :key="run.id" class="rounded-[20px] border border-[color:var(--outline)] bg-white/82 px-4 py-3">
            <button class="w-full text-left" type="button" @click="emit('selectRun', run.id)">
              <div class="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                <div>
                  <p class="font-semibold text-[color:var(--foreground)]">{{ run.status.replaceAll('_', ' ') }}</p>
                  <p class="mt-1 text-sm text-[color:var(--foreground-soft)]">{{ run.statement_label ?? 'Window-only run' }}</p>
                </div>
                <p class="text-sm text-[color:var(--foreground-muted)]">{{ new Date(run.created_at).toLocaleString() }}</p>
              </div>
            </button>
          </article>
        </div>

        <div v-if="selectedRun" class="rounded-[22px] border border-[color:var(--outline)] bg-[rgba(244,231,214,0.24)] p-4">
          <p class="text-sm font-semibold text-[color:var(--foreground)]">Selected run</p>
          <div class="mt-2 grid gap-2 text-sm text-[color:var(--foreground-soft)] md:grid-cols-2">
            <p>Matched: {{ selectedRun.matched_count }}</p>
            <p>Duplicate: {{ selectedRun.duplicate_count }}</p>
            <p>Unmatched external: {{ selectedRun.unmatched_external_count }}</p>
            <p>Unmatched internal: {{ selectedRun.unmatched_internal_count }}</p>
            <p>Invalid: {{ selectedRun.invalid_record_count }}</p>
          </div>
          <div class="mt-4 max-h-[220px] space-y-2 overflow-y-auto pr-1">
            <article v-for="item in selectedRun.items" :key="item.id" class="rounded-[18px] border border-[color:var(--outline)] bg-white/88 px-3 py-2 text-sm text-[color:var(--foreground-soft)]">
              <p class="font-semibold text-[color:var(--foreground)]">{{ item.outcome }} · {{ item.payment_reference }}</p>
              <p class="mt-1">{{ formatCurrency(item.amount_minor, item.currency) }}<span v-if="item.detail"> · {{ item.detail }}</span></p>
            </article>
          </div>
        </div>

        <div>
          <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Fund ledger</p>
          <div class="mt-3 max-h-[220px] space-y-2 overflow-y-auto pr-1">
            <article v-for="entry in fundLedgerEntries" :key="entry.id" class="rounded-[18px] border border-[color:var(--outline)] bg-white/82 px-3 py-2 text-sm text-[color:var(--foreground-soft)]">
              <p class="font-semibold text-[color:var(--foreground)]">{{ entry.entry_type }} · {{ entry.direction }}</p>
              <p class="mt-1">{{ entry.customer_name }} · {{ formatCurrency(entry.amount_minor, entry.currency) }}</p>
            </article>
          </div>
        </div>
      </div>
    </Card>
  </section>
</template>

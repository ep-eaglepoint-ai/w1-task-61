export type AppRole =
  | 'administrator'
  | 'operations_manager'
  | 'warehouse_clerk'
  | 'billing_specialist'
  | 'customer_service_agent'
  | 'auditor'

export interface ApiMeta {
  correlation_id: string
  timestamp: string
}

export interface ApiSuccess<T> {
  data: T
  meta: ApiMeta
}

export interface CollectionPage<T> {
  items: T[]
  total: number
  page: number
  page_size: number
  total_pages: number
  sort_by: string
  sort_order: 'asc' | 'desc'
}

export interface ApiErrorBody {
  code: string
  message: string
  details?: Record<string, unknown>
  retriable: boolean
}

export interface ApiErrorResponse {
  error: ApiErrorBody
  meta: ApiMeta
}

export interface AppModuleDefinition {
  key: string
  label: string
  summary: string
  primaryRole: AppRole
  phase: string
  status: 'implemented' | 'planned'
  verification_status: 'acceptance_pending' | 'acceptance_verified'
  highlights: string[]
}

export interface HealthPayload {
  status: 'ok'
  service: string
  environment: string
  version: string
  checks: {
    database: 'up' | 'down'
    migrations_applied: number
  }
}

export interface BootstrapPayload {
  app_name: string
  version: string
  environment: string
  api_base_path: string
  docs: string[]
  modules: AppModuleDefinition[]
  runtime_policy: {
    env_files_allowed: false
    development_configuration: 'direct_variables'
    frontend_ui_stack: string[]
    e2e_framework: 'playwright'
  }
}

export interface AuthenticatedUser {
  id: string
  username: string
  display_name: string
  require_mfa: boolean
  mfa_enrolled: boolean
  roles: AppRole[]
  permissions: string[]
}

export interface AuthLoginSuccessPayload {
  login_status: 'authenticated'
  access_token: string
  expires_in_seconds: number
  csrf_token: string
  user: AuthenticatedUser
}

export interface AuthLoginMfaPayload {
  login_status: 'mfa_required' | 'mfa_enrollment_required'
  mfa_ticket: string
  enrollment?: {
    secret_base32: string
    otpauth_uri: string
    recovery_codes: string[]
  }
}

export interface MfaEnrollmentStartPayload {
  setup_status: 'pending'
  mfa_ticket: string
  secret_base32: string
  otpauth_uri: string
  recovery_codes: string[]
}

export interface MfaEnrollmentCompletePayload {
  setup_status: 'enabled'
  recovery_codes: string[]
}

export interface SessionSummary {
  id: string
  device_label: string
  is_current: boolean
  last_activity_at: string
  expires_at: string
  revoked_at: string | null
}

export interface ManagedSessionSummary extends SessionSummary {
  user_id: string
  username: string
  user_display_name: string
  user_roles: AppRole[]
}

export interface UserSummary {
  id: string
  username: string
  display_name: string
  email: string
  status: 'active' | 'disabled'
  require_mfa: boolean
  mfa_enrolled: boolean
  roles: AppRole[]
  tag_ids: string[]
  persona_ids: string[]
}

export type InventoryStatus = 'in_stock' | 'issued' | 'in_transit' | 'scrapped'
export type InventoryTrackingMode = 'standard' | 'batch' | 'serial'

export interface LocationTreeBin {
  id: string
  code: string
  name: string
}

export interface LocationTreeZone {
  id: string
  code: string
  name: string
  bins: LocationTreeBin[]
}

export interface LocationTreeWarehouse {
  id: string
  code: string
  name: string
  zones: LocationTreeZone[]
}

export interface InventoryItemSummary {
  id: string
  sku: string
  name: string
  tracking_mode: InventoryTrackingMode
  unit_of_measure: string
}

export interface InventoryBalanceSummary {
  key: string
  warehouse_id: string
  warehouse_name: string
  zone_id: string
  zone_name: string
  bin_id: string
  bin_name: string
  item_id: string
  item_name: string
  sku: string
  status: InventoryStatus
  tracking_key: string
  quantity: number
}

export interface InventoryMovementPayload {
  item_id: string
  quantity: number
  from_bin_id: string
  from_status: InventoryStatus
  to_bin_id: string
  to_status: InventoryStatus
  tracking_key?: string
  reason_code: string
  reference?: {
    type: string
    id: string
  }
}

export interface InventoryMovementResult {
  movement_id: string
  item_id: string
  quantity: number
  source_balance: number
  destination_balance: number
}

export interface InventorySnapshotSummary {
  id: string
  created_at: string
  created_by: string
  line_count: number
}

export interface InventorySnapshotLineSummary {
  item_id: string
  item_name: string
  sku: string
  warehouse_id: string
  warehouse_name: string
  zone_id: string
  zone_name: string
  bin_id: string
  bin_name: string
  status: InventoryStatus
  tracking_key: string
  quantity: number
}

export interface InventorySnapshotDetail extends InventorySnapshotSummary {
  lines: InventorySnapshotLineSummary[]
}

export interface InventoryPointInTimeBalanceResult extends InventorySnapshotLineSummary {
  as_of: string
}

export interface InventoryLedgerEntrySummary {
  id: string
  item_id: string
  item_name: string
  sku: string
  quantity: number
  tracking_key: string
  from_bin_id: string | null
  from_bin_name: string | null
  from_status: InventoryStatus | null
  to_bin_id: string | null
  to_bin_name: string | null
  to_status: InventoryStatus | null
  reason_code: string
  reference_type: string | null
  reference_id: string | null
  performed_by: string
  performed_at: string
}

export interface InventoryScanPayload {
  scan_input: string
}

export interface InventoryScanMatch {
  item_id: string
  sku: string
  item_name: string
  tracking_mode: InventoryTrackingMode
  unit_of_measure: string
  matched_by: 'sku' | 'barcode'
  matched_value: string
}

export interface InventoryScanResult {
  result: 'matched' | 'ambiguous' | 'invalid'
  parsed_kind: 'sku' | 'barcode' | 'unknown'
  normalized_scan: string
  message: string
  matches: InventoryScanMatch[]
}

export interface MoneyAmount {
  amount_minor: number
  currency: string
}

export interface CustomerSummary {
  id: string
  customer_number: string
  display_name: string
  company_name: string | null
  email_masked: string | null
  phone_masked: string | null
  notes: string | null
  created_at: string
}

export interface CustomerContactRevealPayload {
  reason: string
}

export interface CustomerContactRevealResult {
  customer_id: string
  email: string | null
  phone: string | null
}

export interface CustomerCreatePayload {
  display_name: string
  company_name?: string
  email?: string
  phone?: string
  notes?: string
}

export type OrderStatus = 'draft' | 'awaiting_payment' | 'paid' | 'ticketed' | 'fulfilled' | 'cancelled' | 'refunded'
export type OrderPaymentStatus = 'unpaid' | 'paid' | 'refunded'
export type FulfillmentTicketStatus = 'open' | 'ready' | 'issued' | 'closed' | 'voided'

export interface OrderLinePayload {
  item_id: string
  quantity: number
}

export interface OrderCreatePayload {
  customer_id: string
  scheduled_start_at: string
  scheduled_end_at: string
  notes?: string
  lines: OrderLinePayload[]
}

export interface OrderPricingLine {
  item_id: string
  item_name: string
  quantity: number
  unit_rate_minor: number
  rental_days: number
  line_total_minor: number
}

export interface OrderPricingPolicy {
  tax_rate_percent: number
  reschedule_cutoff_hours: number
  cancellation_free_window_minutes: number
  cancellation_fee_percent: number
  cancellation_fee_cap_minor: number
}

export interface OrderPricingSnapshot {
  id: string
  subtotal_minor: number
  tax_minor: number
  total_minor: number
  currency: string
  lines: OrderPricingLine[]
  policy: OrderPricingPolicy
  created_at: string
}

export interface OrderSummary {
  id: string
  order_number: string
  customer_id: string
  customer_name: string
  status: OrderStatus
  payment_status: OrderPaymentStatus
  scheduled_start_at: string
  scheduled_end_at: string
  total_minor: number
  currency: string
  latest_ticket_status: FulfillmentTicketStatus | null
  created_at: string
}

export interface FulfillmentAllocationSummary {
  id: number
  item_id: string
  item_name: string
  source_bin_id: string
  source_bin_name: string
  requested_quantity: number
  allocated_quantity: number
  status: 'planned' | 'issued' | 'voided'
}

export interface FulfillmentTicketSummary {
  id: string
  ticket_number: string
  status: FulfillmentTicketStatus
  created_at: string
  ready_at: string | null
  issued_at: string | null
  closed_at: string | null
  voided_at: string | null
  allocations: FulfillmentAllocationSummary[]
}

export interface OrderTimelineEvent {
  id: string
  event_type: string
  summary: string
  actor_display_name: string | null
  created_at: string
  metadata: Record<string, unknown> | null
}

export interface RefundRequestSummary {
  id: string
  amount_minor: number
  currency: string
  reason: string
  status: 'requested' | 'approved'
  created_at: string
}

export interface OrderDetail {
  id: string
  order_number: string
  customer: CustomerSummary
  status: OrderStatus
  payment_status: OrderPaymentStatus
  scheduled_start_at: string
  scheduled_end_at: string
  notes: string | null
  currency: string
  pricing_snapshot: OrderPricingSnapshot
  ticket: FulfillmentTicketSummary | null
  timeline: OrderTimelineEvent[]
  refunds: RefundRequestSummary[]
  created_at: string
}

export interface OrderActionResult {
  order_id: string
  status: OrderStatus
  payment_status: OrderPaymentStatus
}

export interface OrderCancellationResult extends OrderActionResult {
  cancellation_fee: MoneyAmount
  refundable_balance: MoneyAmount
  policy_applied: OrderPricingPolicy
}

export interface OrderRefundPayload {
  amount_minor?: number
  reason: string
}

export interface OrderReschedulePayload {
  new_start_at: string
  new_end_at: string
  reason: string
}

export interface OrdersWorkspaceBootstrap {
  customers: CustomerSummary[]
  orders: OrderSummary[]
  items: InventoryItemSummary[]
  balances: InventoryBalanceSummary[]
}

export type BillingScheduleType = 'monthly' | 'one_time'
export type BillingScheduleStatus = 'active' | 'paused' | 'completed'
export type BillingRunType = 'monthly' | 'penalty'
export type BillingRunStatus = 'completed' | 'completed_with_exceptions' | 'failed'
export type BillType = 'initial' | 'recurring' | 'supplemental' | 'penalty'
export type BillStatus = 'scheduled' | 'generated' | 'issued' | 'partially_paid' | 'paid' | 'overdue' | 'penalized' | 'closed' | 'waived'

export interface BillingTerms {
  due_in_days: number
  grace_period_days: number
  late_fee_rate_bps: number
  late_fee_minimum_minor: number
}

export interface BillingScheduleCreatePayload {
  customer_id: string
  order_id: string
  schedule_type: BillingScheduleType
  next_generation_at: string
  amount_minor?: number
  notes?: string
  billing_terms: BillingTerms
}

export interface BillingScheduleSummary {
  id: string
  customer_id: string
  customer_name: string
  order_id: string
  order_number: string
  schedule_type: BillingScheduleType
  status: BillingScheduleStatus
  amount_minor: number
  currency: string
  next_generation_at: string
  due_in_days: number
  grace_period_days: number
  late_fee_rate_bps: number
  late_fee_minimum_minor: number
  notes: string | null
  created_at: string
}

export interface BillingRunRequest {
  run_type: BillingRunType
  as_of?: string
  note?: string
}

export interface BillingRunSummary {
  id: string
  run_type: BillingRunType
  status: BillingRunStatus
  as_of: string
  generated_bill_count: number
  affected_schedule_count: number
  note: string | null
  created_at: string
}

export interface BillLineSummary {
  id: number
  line_type: 'base' | 'penalty' | 'supplemental' | 'waiver'
  description: string
  quantity: number
  unit_amount_minor: number
  line_total_minor: number
}

export interface InvoiceSummary {
  id: string
  invoice_number: string
  status: 'issued'
  issued_at: string
  total_minor: number
  currency: string
}

export interface ReceiptSummary {
  id: string
  receipt_number: string
  receipt_type: 'waiver' | 'payment'
  issued_at: string
  amount_minor: number
  currency: string
}

export type PaymentMethod = 'cash' | 'check' | 'card' | 'wechat'
export type PaymentPostingStatus = 'posted' | 'allocated' | 'duplicate'
export type PaymentSource = 'offline' | 'wechat_notification'
export type ReconciliationRunStatus = 'queued' | 'processing' | 'completed' | 'completed_with_exceptions' | 'failed'
export type ReconciliationOutcome = 'matched' | 'duplicate' | 'unmatched_internal' | 'unmatched_external' | 'invalid_record'

export interface PaymentAllocationSummary {
  id: number
  bill_id: string
  bill_number: string
  allocated_minor: number
}

export interface PaymentPostingPayload {
  customer_id: string
  bill_ids: string[]
  payment_method: PaymentMethod
  amount: MoneyAmount
  payment_reference: string
  posted_at: string
  notes?: string
}

export interface PaymentPostingSummary {
  id: string
  customer_id: string
  customer_name: string
  payment_method: PaymentMethod
  source: PaymentSource
  payment_reference: string
  amount_minor: number
  currency: string
  status: PaymentPostingStatus
  posted_at: string
  receipt_number: string | null
  created_at: string
  allocations: PaymentAllocationSummary[]
}

export interface StatementImportRowPayload {
  payment_reference: string
  amount_minor: number
  currency: string
  posted_at: string
  raw_description?: string
}

export interface StatementImportPayload {
  statement_label: string
  parser_profile: string
  rows: StatementImportRowPayload[]
}

export interface StatementImportSummary {
  id: string
  statement_label: string
  parser_profile: string
  row_count: number
  valid_row_count: number
  invalid_row_count: number
  created_at: string
}

export interface WeChatNotificationPayload {
  customer_id: string
  bill_ids: string[]
  amount: MoneyAmount
  payment_reference: string
  posted_at: string
  transaction_id: string
  notes?: string
}

export interface DuplicateReferenceResult {
  result: 'duplicate_reference'
  payment_reference: string
  existing_posting_id: string
}

export interface ReconciliationRunRequest {
  statement_import_id?: string
  window_start_at?: string
  window_end_at?: string
}

export interface ReconciliationRunSummary {
  id: string
  status: ReconciliationRunStatus
  statement_import_id: string | null
  statement_label: string | null
  matched_count: number
  duplicate_count: number
  unmatched_internal_count: number
  unmatched_external_count: number
  invalid_record_count: number
  created_at: string
}

export interface ReconciliationRunItemSummary {
  id: number
  outcome: ReconciliationOutcome
  payment_reference: string
  amount_minor: number
  currency: string
  detail: string | null
}

export interface ReconciliationRunDetail extends ReconciliationRunSummary {
  items: ReconciliationRunItemSummary[]
}

export interface FundLedgerEntrySummary {
  id: string
  entry_type: 'payment_posted' | 'payment_allocated' | 'reconciliation_adjustment'
  direction: 'credit' | 'debit'
  customer_id: string
  customer_name: string
  bill_id: string | null
  bill_number: string | null
  payment_posting_id: string | null
  amount_minor: number
  currency: string
  created_at: string
}

export interface AnnouncementSummary {
  id: string
  title: string
  body: string
  status: 'draft' | 'published'
  target_roles: AppRole[]
  target_tag_ids: string[]
  target_persona_ids: string[]
  published_at: string | null
  starts_at: string | null
  ends_at: string | null
  created_at: string
}

export interface AnnouncementCreatePayload {
  title: string
  body: string
  target_roles: AppRole[]
  target_tag_ids?: string[]
  target_persona_ids?: string[]
  starts_at?: string
  ends_at?: string
}

export interface CampaignSummary {
  id: string
  name: string
  summary: string
  status: 'draft' | 'active'
  target_roles: AppRole[]
  target_tag_ids: string[]
  target_persona_ids: string[]
  starts_at: string | null
  ends_at: string | null
  created_at: string
}

export interface CampaignCreatePayload {
  name: string
  summary: string
  target_roles: AppRole[]
  target_tag_ids?: string[]
  target_persona_ids?: string[]
  starts_at?: string
  ends_at?: string
}

export interface QuestionSummary {
  id: string
  category: string
  prompt: string
  answer: string
  status: 'active' | 'retired'
  created_at: string
}

export interface QuestionCreatePayload {
  category: string
  prompt: string
  answer: string
}

export interface TestPaperSummary {
  id: string
  title: string
  status: 'draft' | 'published'
  target_roles: AppRole[]
  question_count: number
  created_at: string
}

export interface TestPaperCreatePayload {
  title: string
  target_roles: AppRole[]
  question_ids: string[]
}

export interface ProfileCompletenessPrompt {
  rule_key: string
  label: string
  message: string
  weight: number
}

export interface ProfileCompletenessSummary {
  score_percent: number
  threshold_percent: number
  threshold_met: boolean
  prompts: ProfileCompletenessPrompt[]
}

export interface PrivacyAccessLogSummary {
  id: number
  actor_id: string | null
  resource_type: string
  resource_id: string
  field_group: string
  reason: string
  correlation_id: string
  created_at: string
}

export type JobTriggerMode = 'scheduled' | 'manual_override'

export interface JobRunSummary {
  id: number
  job_name: string
  status: 'pending' | 'running' | 'completed' | 'completed_with_errors' | 'failed'
  window_key: string
  trigger_mode: JobTriggerMode
  records_processed: number
  records_failed: number
  error_code: string | null
  started_at: string
  finished_at: string | null
}

export interface ScheduledJobStatusSummary {
  inventory_snapshot_next_at: string
  monthly_billing_next_at: string
  penalty_evaluation_next_at: string
  timezone: string
  recent_runs: JobRunSummary[]
}

export interface TagSummary {
  id: string
  name: string
  created_at: string
}

export interface PersonaSummary {
  id: string
  name: string
  description: string
  created_at: string
}

export interface TagCreatePayload {
  name: string
}

export interface PersonaCreatePayload {
  name: string
  description: string
}

export interface ExperimentVariantCreatePayload {
  key: string
  label: string
  allocation_percent: number
}

export interface ExperimentVariantSummary {
  id: string
  key: string
  label: string
  allocation_percent: number
}

export interface ExperimentSummary {
  id: string
  experiment_key: string
  label: string
  status: 'draft' | 'active' | 'paused' | 'archived'
  flag_id: string | null
  variants: ExperimentVariantSummary[]
  created_at: string
}

export interface ExperimentCreatePayload {
  experiment_key: string
  label: string
  flag_id?: string
  variants: ExperimentVariantCreatePayload[]
}

export interface FeatureFlagSummary {
  id: string
  flag_key: string
  label: string
  status: 'draft' | 'active' | 'paused' | 'rolled_back' | 'archived'
  rollout_percent: number
  allowed_roles: AppRole[]
  description: string
  created_at: string
}

export interface FeatureFlagCreatePayload {
  flag_key: string
  label: string
  description: string
  rollout_percent: number
  allowed_roles: AppRole[]
}

export interface FeatureFlagActionPayload {
  note?: string
}

export interface FeatureFlagEvaluationSummary {
  flag_id: string
  flag_key: string
  label: string
  status: FeatureFlagSummary['status']
  enabled: boolean
  reason: 'flag_not_active' | 'role_not_allowed' | 'outside_rollout' | 'enabled'
  rollout_percent: number
  bucket_percent: number
}

export interface ExperimentAssignmentSummary {
  experiment_id: string
  experiment_key: string
  label: string
  status: ExperimentSummary['status']
  linked_flag_id: string | null
  linked_flag_enabled: boolean
  assigned_variant: ExperimentVariantSummary | null
  bucket_percent: number | null
}

export interface MonitoringRollupSummary {
  id: string
  window_start_at: string
  window_end_at: string
  request_count: number
  error_count: number
  error_rate_percent: number
  p95_latency_ms: number
  context_samples: MonitoringContextSample[]
  created_at: string
}

export interface MonitoringContextSample {
  correlation_id: string
  actor_id: string | null
  session_id: string | null
  method: string
  path: string
  status_code: number
  created_at: string
}

export interface EnvironmentImportPayload {
  label: string
  mapping_profile_id: string
  source_timezone?: string
  rows: Array<Record<string, string | number | null>>
}

export type EnvironmentFieldKey = 'warehouse_name' | 'recorded_at' | 'temperature' | 'humidity_pct' | 'wind_speed' | 'precipitation'
export type EnvironmentTemperatureUnit = 'c' | 'f'
export type EnvironmentWindSpeedUnit = 'mps' | 'kph' | 'mph'
export type EnvironmentPrecipitationUnit = 'mm' | 'in'
export type MissingValueStrategy = 'flag_invalid' | 'fill_zero_precipitation'

export interface EnvironmentMappingProfileSummary {
  id: string
  name: string
  source_timezone: string
  temperature_unit: EnvironmentTemperatureUnit
  wind_speed_unit: EnvironmentWindSpeedUnit
  precipitation_unit: EnvironmentPrecipitationUnit
  missing_value_strategy: MissingValueStrategy
  field_mapping: Record<EnvironmentFieldKey, string>
  created_at: string
}

export interface EnvironmentMappingProfileCreatePayload {
  name: string
  source_timezone: string
  temperature_unit: EnvironmentTemperatureUnit
  wind_speed_unit: EnvironmentWindSpeedUnit
  precipitation_unit: EnvironmentPrecipitationUnit
  missing_value_strategy: MissingValueStrategy
  field_mapping: Record<EnvironmentFieldKey, string>
}

export interface DataQualityDetail {
  code:
    | 'mapping_applied'
    | 'timezone_aligned'
    | 'unit_converted'
    | 'missing_filled'
    | 'missing_required'
    | 'out_of_range'
  severity: 'info' | 'warning' | 'error'
  field: EnvironmentFieldKey | 'recorded_at_utc'
  message: string
}

export interface DataCleansingRunSummary {
  id: string
  label: string
  mapping_profile_id: string | null
  mapping_profile_name: string | null
  source_timezone: string
  status: 'completed' | 'completed_with_errors'
  row_count: number
  valid_count: number
  invalid_count: number
  created_at: string
}

export interface EnvironmentRecordSummary {
  id: number
  run_id: string
  warehouse_name: string
  source_recorded_at: string | null
  recorded_at: string
  temperature_c: number | null
  humidity_pct: number | null
  wind_speed_mps: number | null
  precipitation_mm: number | null
  quality_tags: string[]
  row_status: 'valid' | 'invalid'
  quality_details: DataQualityDetail[]
}

export interface AuditLogSummary {
  id: string
  event_type: string
  action: string
  actor_id: string | null
  resource_type: string | null
  resource_id: string | null
  summary: string
  correlation_id: string
  created_at: string
}

export interface SystemReadinessSummary {
  backup_script_path: string
  restore_script_path: string
  release_checklist_path: string
  security_review_path: string
  backup_restore_ready: boolean
  release_checklist_ready: boolean
  regression_commands: string[]
}

export interface BillSummary {
  id: string
  bill_number: string
  customer_id: string
  customer_name: string
  order_id: string | null
  order_number: string | null
  bill_type: BillType
  status: BillStatus
  due_at: string
  total_minor: number
  balance_minor: number
  currency: string
  invoice_number: string | null
  receipt_number: string | null
  created_at: string
}

export interface BillDetail {
  id: string
  bill_number: string
  schedule_id: string | null
  customer_id: string
  customer_name: string
  order_id: string | null
  order_number: string | null
  bill_type: BillType
  status: BillStatus
  due_at: string
  generated_at: string
  issued_at: string | null
  closed_at: string | null
  waived_at: string | null
  currency: string
  subtotal_minor: number
  tax_minor: number
  penalty_minor: number
  total_minor: number
  amount_paid_minor: number
  amount_waived_minor: number
  balance_minor: number
  source_bill_id: string | null
  generation_run_id: string | null
  lines: BillLineSummary[]
  invoice: InvoiceSummary | null
  receipt: ReceiptSummary | null
  created_at: string
}

export interface BillActionResult {
  bill_id: string
  status: BillStatus
  balance_minor: number
}

export interface BillWaivePayload {
  reason: string
}

export interface BillCreatePayload {
  customer_id: string
  order_id?: string
  bill_type: 'initial' | 'supplemental'
  amount_minor: number
  due_at: string
  description: string
}

export interface BillingWorkspaceBootstrap {
  schedules: BillingScheduleSummary[]
  runs: BillingRunSummary[]
  bills: BillSummary[]
  orders: OrderSummary[]
  customers: CustomerSummary[]
  postings: PaymentPostingSummary[]
  reconciliation_runs: ReconciliationRunSummary[]
  statement_imports: StatementImportSummary[]
  fund_ledger_entries: FundLedgerEntrySummary[]
}

export const moduleCatalog: AppModuleDefinition[] = [
  {
    key: 'admin',
    label: 'Administrator',
    summary: 'Manage users, sessions, and security posture for the offline deployment.',
    primaryRole: 'administrator',
    phase: 'Phase 2',
    status: 'implemented',
    verification_status: 'acceptance_pending',
    highlights: ['RBAC governance', 'session revocation', 'managed-user creation'],
  },
  {
    key: 'inventory',
    label: 'Warehouse Operations',
    summary: 'Track warehouse stock with ledger-backed movement, projections, and snapshots.',
    primaryRole: 'warehouse_clerk',
    phase: 'Phase 3',
    status: 'implemented',
    verification_status: 'acceptance_pending',
    highlights: ['movement console', 'non-negative validation', 'snapshot history'],
  },
  {
    key: 'orders',
    label: 'Customer Service',
    summary: 'Guide orders through customer intake, pricing, ticketing, fulfillment, and policy checks.',
    primaryRole: 'customer_service_agent',
    phase: 'Phase 4',
    status: 'implemented',
    verification_status: 'acceptance_pending',
    highlights: ['pricing snapshots', 'immutable timeline', 'schedule controls'],
  },
  {
    key: 'billing',
    label: 'Billing And Funds',
    summary: 'Generate bills, post offline payments, reconcile WeChat activity, and track receipts.',
    primaryRole: 'billing_specialist',
    phase: 'Phase 5-6',
    status: 'implemented',
    verification_status: 'acceptance_pending',
    highlights: ['monthly bill generation', 'offline payment posting', 'reconciliation runs'],
  },
  {
    key: 'operations',
    label: 'Operations Enablement',
    summary: 'Publish announcements, manage campaigns, curate training questions, and review profile prompts.',
    primaryRole: 'operations_manager',
    phase: 'Phase 7',
    status: 'implemented',
    verification_status: 'acceptance_pending',
    highlights: ['published announcements', 'active campaigns', 'question bank'],
  },
  {
    key: 'audit',
    label: 'Audit And Monitoring',
    summary: 'Review audit history, feature flags, monitoring rollups, and cleansing runs.',
    primaryRole: 'auditor',
    phase: 'Phase 8',
    status: 'implemented',
    verification_status: 'acceptance_pending',
    highlights: ['audit history', 'feature flags', 'p95 visibility'],
  },
]

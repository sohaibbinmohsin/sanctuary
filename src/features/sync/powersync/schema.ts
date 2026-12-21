import { column, Schema, Table } from '@powersync/web'

const organizations = new Table({
  name: column.text,
  initials: column.text,
  logo_r2_key: column.text,
  description: column.text,
  facebook_url: column.text,
  instagram_url: column.text,
  website_url: column.text,
  public_enabled: column.integer, // 0/1
  public_slug: column.text,
  setup_completed: column.integer, // 0/1
  currency: column.text, // 'PKR' | 'USD'
  enabled_modules: column.text,
  service_cities: column.text,
  created_at: column.text,
})

const org_members = new Table(
  {
    org_id: column.text,
    user_id: column.text,
    role: column.text,
    created_at: column.text,
  },
  { indexes: { by_user: ['user_id'], by_org: ['org_id'] } },
)

const animal_statuses = new Table(
  {
    org_id: column.text,
    label: column.text,
    sort_order: column.integer,
    counts_as_in_care: column.integer,
    archived: column.integer,
    created_at: column.text,
  },
  { indexes: { by_org: ['org_id'] } },
)

const animals = new Table(
  {
    org_id: column.text,
    shelter_code: column.text,
    name: column.text,
    species: column.text,
    sex: column.text,
    sterilized: column.text,
    life_stage: column.text,
    age_years: column.integer,
    age_months: column.integer,
    markings: column.text,
    intake_date: column.text,
    status_id: column.text,
    notes: column.text,
    archived: column.integer,
    created_at: column.text,
    updated_at: column.text,
  },
  { indexes: { by_org: ['org_id'], by_status: ['status_id'] } },
)

const animal_relationships = new Table(
  {
    org_id: column.text,
    animal_id: column.text,
    related_animal_id: column.text,
    relationship_type: column.text, // 'bonded' | 'mother' | 'child' | 'sibling' | 'incompatible'
    notes: column.text,
    created_at: column.text,
  },
  {
    indexes: {
      by_animal: ['animal_id'],
      by_related: ['related_animal_id'],
      by_org: ['org_id'],
    },
  },
)

const treatments = new Table(
  {
    org_id: column.text,
    animal_id: column.text,
    treated_at: column.text,
    treatment_type: column.text,
    vaccine: column.text,
    notes: column.text,
    ledger_entry_id: column.text,
    hide_from_public: column.integer, // 0/1
    created_at: column.text,
  },
  { indexes: { by_animal: ['animal_id'], by_org: ['org_id'] } },
)

const ledger_categories = new Table(
  {
    org_id: column.text,
    label: column.text,
    direction: column.text,
    archived: column.integer,
    created_at: column.text,
  },
  { indexes: { by_org: ['org_id'] } },
)

const ledger_entries = new Table(
  {
    org_id: column.text,
    category_id: column.text,
    direction: column.text,
    amount_cents: column.integer,
    currency: column.text, // 'PKR' | 'USD'
    entry_date: column.text,
    notes: column.text,
    animal_id: column.text,
    donor_id: column.text,
    is_anonymous: column.integer,
    hide_from_public: column.integer, // 0/1
    created_at: column.text,
  },
  { indexes: { by_org: ['org_id'], by_animal: ['animal_id'], by_donor: ['donor_id'] } },
)

const photos = new Table(
  {
    org_id: column.text,
    animal_id: column.text,
    r2_key: column.text,
    local_only: column.integer,
    upload_state: column.text,
    capture_source: column.text,
    verified: column.integer, // 0/1 — never set to 1 from the client
    created_at: column.text,
  },
  { indexes: { by_animal: ['animal_id'], by_state: ['upload_state'] } },
)

const ledger_attachments = new Table(
  {
    org_id: column.text,
    ledger_entry_id: column.text,
    r2_key: column.text,
    local_only: column.integer,
    upload_state: column.text,
    created_at: column.text,
  },
  {
    indexes: {
      by_entry: ['ledger_entry_id'],
      by_state: ['upload_state'],
    },
  },
)

const checklist_items = new Table(
  {
    org_id: column.text,
    animal_id: column.text,
    added_at: column.text,
    added_by: column.text,
  },
  { indexes: { by_org: ['org_id'], by_animal: ['animal_id'] } },
)

const checklist_checks = new Table(
  {
    org_id: column.text,
    animal_id: column.text,
    check_date: column.text,
    checked_at: column.text,
    checked_by: column.text,
  },
  {
    indexes: {
      by_org: ['org_id'],
      by_animal_date: ['animal_id', 'check_date'],
    },
  },
)

const rescue_reports = new Table(
  {
    org_id: column.text,
    report_number: column.text,
    category: column.text,
    species: column.text,
    chief_complaint: column.text,
    status: column.text,
    location_area: column.text,
    location_landmark: column.text,
    city: column.text,
    latitude: column.real,
    longitude: column.real,
    life_stage: column.text,
    reporter_name: column.text,
    reporter_phone: column.text,
    reporter_cnic: column.text,
    transport_type: column.text,
    disposition_type: column.text,
    animal_id: column.text,
    legal_notes: column.text,
    dismissal_reason: column.text,
    reporter_resumed_at: column.text,
    stage_logged_at: column.text,
    stage_accepted_at: column.text,
    stage_dispatched_at: column.text,
    stage_attended_at: column.text,
    intake_source: column.text,
    animal_count: column.integer,
    group_breakdown: column.text,
    archived: column.integer,
    is_public_broadcast: column.integer,
    is_public_trackable: column.integer,
    created_at: column.text,
    updated_at: column.text,
  },
  {
    indexes: {
      by_org: ['org_id'],
      by_status: ['status'],
      by_animal: ['animal_id'],
    },
  },
)

const report_photos = new Table(
  {
    org_id: column.text,
    report_id: column.text,
    r2_key: column.text,
    local_only: column.integer,
    upload_state: column.text,
    created_at: column.text,
  },
  { indexes: { by_report: ['report_id'] } },
)

const membership_types = new Table(
  {
    org_id: column.text,
    label: column.text,
    archived: column.integer,
    created_at: column.text,
  },
  { indexes: { by_org: ['org_id'] } },
)

const donors = new Table(
  {
    org_id: column.text,
    display_name: column.text,
    membership_type_id: column.text,
    monthly_amount_cents: column.integer,
    currency: column.text,
    archived: column.integer,
    created_at: column.text,
    updated_at: column.text,
  },
  { indexes: { by_org: ['org_id'], by_type: ['membership_type_id'] } },
)

const donor_received_months = new Table(
  {
    org_id: column.text,
    donor_id: column.text,
    month: column.text,
    created_at: column.text,
  },
  { indexes: { by_org: ['org_id'], by_donor: ['donor_id'] } },
)

export const AppSchema = new Schema({
  organizations,
  org_members,
  animal_statuses,
  animals,
  animal_relationships,
  treatments,
  ledger_categories,
  ledger_entries,
  photos,
  ledger_attachments,
  checklist_items,
  checklist_checks,
  rescue_reports,
  report_photos,
  membership_types,
  donors,
  donor_received_months,
})

export const schema = AppSchema

export type Database = (typeof AppSchema)['types']
export type OrganizationRecord = Database['organizations']
export type OrgMemberRecord = Database['org_members']
export type AnimalStatusRecord = Database['animal_statuses']
export type AnimalRecord = Omit<
  Database['animals'],
  'life_stage' | 'age_years' | 'age_months' | 'sterilized'
> & {
  life_stage?: 'adult' | 'child' | null
  age_years?: number | null
  age_months?: number | null
  sterilized?: 'yes' | 'no' | 'unknown' | null
}
export type AnimalRelationshipRecord = Database['animal_relationships']
export type TreatmentRecord = Database['treatments']
export type LedgerCategoryRecord = Database['ledger_categories']
export type LedgerEntryRecord = Database['ledger_entries']
export type PhotoRecord = Database['photos']
export type LedgerAttachmentRecord = Database['ledger_attachments']
export type ChecklistItemRecord = Database['checklist_items']
export type ChecklistCheckRecord = Database['checklist_checks']
export type RescueReportRecord = Database['rescue_reports']
export type ReportPhotoRecord = Database['report_photos']
export type MembershipTypeRecord = Database['membership_types']
export type DonorRecord = Database['donors']
export type DonorReceivedMonthRecord = Database['donor_received_months']

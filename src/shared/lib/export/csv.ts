function escapeCsvField(value: string | number | null | undefined): string {
  const s = value == null ? '' : String(value)
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

function toCsv(
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
): string {
  const lines = [
    headers.map(escapeCsvField).join(','),
    ...rows.map((row) => row.map(escapeCsvField).join(',')),
  ]
  return lines.join('\n')
}

export type AnimalCsvRow = {
  shelter_code: string
  name?: string | null
  species: string
  markings?: string | null
  status?: string | null
  sex?: string | null
  intake_date?: string | null
  notes?: string | null
}

export function animalsToCsv(rows: AnimalCsvRow[]): string {
  return toCsv(
    [
      'shelter_code',
      'name',
      'species',
      'sex',
      'markings',
      'status',
      'intake_date',
      'notes',
    ],
    rows.map((r) => [
      r.shelter_code,
      r.name,
      r.species,
      r.sex,
      r.markings,
      r.status,
      r.intake_date,
      r.notes,
    ]),
  )
}

export type TreatmentCsvRow = {
  shelter_code?: string | null
  treated_at: string
  treatment_type: string
  notes?: string | null
}

export function treatmentsToCsv(rows: TreatmentCsvRow[]): string {
  return toCsv(
    ['shelter_code', 'treated_at', 'treatment_type', 'notes'],
    rows.map((r) => [r.shelter_code, r.treated_at, r.treatment_type, r.notes]),
  )
}

export type LedgerCsvRow = {
  entry_date: string
  direction: string
  category?: string | null
  amount_cents: number
  currency?: string | null
  notes?: string | null
  shelter_code?: string | null
  donor_name?: string | null
}

export function ledgerToCsv(rows: LedgerCsvRow[]): string {
  return toCsv(
    [
      'entry_date',
      'direction',
      'category',
      'amount_cents',
      'currency',
      'notes',
      'shelter_code',
      'donor_name',
    ],
    rows.map((r) => [
      r.entry_date,
      r.direction,
      r.category,
      r.amount_cents,
      r.currency ?? 'PKR',
      r.notes,
      r.shelter_code,
      r.donor_name,
    ]),
  )
}

export type RescueReportCsvRow = {
  report_number: string
  status: string
  category?: string | null
  species?: string | null
  life_stage?: string | null
  animal_count?: number | null
  group_breakdown?: string | null
  chief_complaint?: string | null
  intake_source?: string | null
  transport_type?: string | null
  disposition_type?: string | null
  location_area?: string | null
  location_landmark?: string | null
  city?: string | null
  latitude?: number | null
  longitude?: number | null
  reporter_name?: string | null
  reporter_phone?: string | null
  reporter_cnic?: string | null
  legal_notes?: string | null
  dismissal_reason?: string | null
  stage_logged_at?: string | null
  stage_accepted_at?: string | null
  stage_dispatched_at?: string | null
  stage_attended_at?: string | null
  linked_animal_codes?: string | null
  photo_count?: number | null
  archived?: number | boolean | null
  created_at?: string | null
  updated_at?: string | null
}

export function rescueReportsToCsv(rows: RescueReportCsvRow[]): string {
  return toCsv(
    [
      'report_number',
      'status',
      'category',
      'species',
      'life_stage',
      'animal_count',
      'group_breakdown',
      'chief_complaint',
      'intake_source',
      'transport_type',
      'disposition_type',
      'location_area',
      'location_landmark',
      'city',
      'latitude',
      'longitude',
      'reporter_name',
      'reporter_phone',
      'reporter_cnic',
      'legal_notes',
      'dismissal_reason',
      'stage_logged_at',
      'stage_accepted_at',
      'stage_dispatched_at',
      'stage_attended_at',
      'linked_animal_codes',
      'photo_count',
      'archived',
      'created_at',
      'updated_at',
    ],
    rows.map((r) => [
      r.report_number,
      r.status,
      r.category,
      r.species,
      r.life_stage,
      r.animal_count,
      r.group_breakdown,
      r.chief_complaint,
      r.intake_source,
      r.transport_type,
      r.disposition_type,
      r.location_area,
      r.location_landmark,
      r.city,
      r.latitude,
      r.longitude,
      r.reporter_name,
      r.reporter_phone,
      r.reporter_cnic,
      r.legal_notes,
      r.dismissal_reason,
      r.stage_logged_at,
      r.stage_accepted_at,
      r.stage_dispatched_at,
      r.stage_attended_at,
      r.linked_animal_codes,
      r.photo_count,
      r.archived == null ? null : Number(Boolean(r.archived)),
      r.created_at,
      r.updated_at,
    ]),
  )
}

export type ChecklistCsvRow = {
  check_date: string
  shelter_code?: string | null
  animal_name?: string | null
  checked_at?: string | null
  checked_by?: string | null
}

export function checklistsToCsv(rows: ChecklistCsvRow[]): string {
  return toCsv(
    ['check_date', 'shelter_code', 'animal_name', 'checked_at', 'checked_by'],
    rows.map((r) => [
      r.check_date,
      r.shelter_code,
      r.animal_name,
      r.checked_at,
      r.checked_by,
    ]),
  )
}

export type AnimalRelationshipCsvRow = {
  shelter_code?: string | null
  related_shelter_code?: string | null
  relationship_type: string
  created_at?: string | null
}

export function animalRelationshipsToCsv(rows: AnimalRelationshipCsvRow[]): string {
  return toCsv(
    ['shelter_code', 'related_shelter_code', 'relationship_type', 'created_at'],
    rows.map((r) => [
      r.shelter_code,
      r.related_shelter_code,
      r.relationship_type,
      r.created_at,
    ]),
  )
}

export type DonorCsvRow = {
  display_name: string
  membership_type?: string | null
  monthly_amount_cents?: number | null
  currency?: string | null
  archived: number
  received_months?: string | null
}

export function donorsToCsv(rows: DonorCsvRow[]): string {
  return toCsv(
    [
      'display_name',
      'membership_type',
      'monthly_amount_cents',
      'currency',
      'archived',
      'received_months',
    ],
    rows.map((r) => [
      r.display_name,
      r.membership_type,
      r.monthly_amount_cents,
      r.currency,
      r.archived,
      r.received_months,
    ]),
  )
}


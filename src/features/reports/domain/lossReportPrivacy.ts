export type LossReportRecord = {
  report_number?: string | null
  created_at?: string | null
  city?: string | null
  location_area?: string | null
  found_at?: string | null
  reporter_name?: string | null
  reporter_phone?: string | null
  reporter_cnic?: string | null
  place_audio_key?: string | null
  when_audio_key?: string | null
  food_text?: string | null
  food_audio_key?: string | null
  medicine_text?: string | null
  medicine_audio_key?: string | null
  recent_change_text?: string | null
  recent_change_audio_key?: string | null
  other_animals_text?: string | null
  other_animals_audio_key?: string | null
}

export type PublicLossReportView = {
  reportNumber: string
  createdAt: string | null
  city: string | null
  locationArea: string | null
  foundAt: string | null
}

export function toPublicLossReportView(record: LossReportRecord): PublicLossReportView {
  return {
    reportNumber: (record.report_number ?? '').trim(),
    createdAt: record.created_at ?? null,
    city: record.city ?? null,
    locationArea: record.location_area ?? null,
    foundAt: record.found_at ?? null,
  }
}

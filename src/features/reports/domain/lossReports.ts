import { supabase } from '@/shared/lib/supabase'
import { canViewLossReports } from '@/features/reports/domain/lossReportAccess'

async function assertCanViewLossReports(): Promise<void> {
  const { data } = await supabase.auth.getSession()
  if (!canViewLossReports(data.session?.user?.email)) {
    throw new Error('Loss reports are not available for this account.')
  }
}

export type LossReportMedia = {
  id: string
  r2_key: string
  kind: 'photo' | 'video' | string
}

export type LossReport = {
  id: string
  report_number: string
  city: string | null
  location_area: string | null
  location_landmark: string | null
  latitude: number | null
  longitude: number | null
  place_text: string | null
  found_at: string | null
  place_audio_key: string | null
  when_audio_key: string | null
  food_text: string | null
  food_audio_key: string | null
  medicine_text: string | null
  medicine_audio_key: string | null
  recent_change_text: string | null
  recent_change_audio_key: string | null
  other_animals_text: string | null
  other_animals_audio_key: string | null
  reporter_name: string | null
  reporter_phone: string | null
  reporter_cnic: string | null
  share_acknowledged: boolean
  created_at: string
  media: LossReportMedia[]
}

function asMedia(value: unknown): LossReportMedia[] {
  if (!Array.isArray(value)) return []
  return value
    .map((item) => {
      if (!item || typeof item !== 'object') return null
      const row = item as Record<string, unknown>
      if (typeof row.id !== 'string' || typeof row.r2_key !== 'string') return null
      return {
        id: row.id,
        r2_key: row.r2_key,
        kind: typeof row.kind === 'string' ? row.kind : 'photo',
      }
    })
    .filter((item): item is LossReportMedia => item !== null)
}

function asReport(row: Record<string, unknown>, media: LossReportMedia[]): LossReport {
  return {
    id: String(row.id ?? ''),
    report_number: String(row.report_number ?? ''),
    city: (row.city as string | null) ?? null,
    location_area: (row.location_area as string | null) ?? null,
    location_landmark: (row.location_landmark as string | null) ?? null,
    latitude: typeof row.latitude === 'number' ? row.latitude : null,
    longitude: typeof row.longitude === 'number' ? row.longitude : null,
    place_text: (row.place_text as string | null) ?? null,
    found_at: (row.found_at as string | null) ?? null,
    place_audio_key: (row.place_audio_key as string | null) ?? null,
    when_audio_key: (row.when_audio_key as string | null) ?? null,
    food_text: (row.food_text as string | null) ?? null,
    food_audio_key: (row.food_audio_key as string | null) ?? null,
    medicine_text: (row.medicine_text as string | null) ?? null,
    medicine_audio_key: (row.medicine_audio_key as string | null) ?? null,
    recent_change_text: (row.recent_change_text as string | null) ?? null,
    recent_change_audio_key: (row.recent_change_audio_key as string | null) ?? null,
    other_animals_text: (row.other_animals_text as string | null) ?? null,
    other_animals_audio_key: (row.other_animals_audio_key as string | null) ?? null,
    reporter_name: (row.reporter_name as string | null) ?? null,
    reporter_phone: (row.reporter_phone as string | null) ?? null,
    reporter_cnic: (row.reporter_cnic as string | null) ?? null,
    share_acknowledged: row.share_acknowledged === true,
    created_at: String(row.created_at ?? ''),
    media,
  }
}

export async function listLossReports(): Promise<LossReport[]> {
  await assertCanViewLossReports()
  const { data, error } = await supabase
    .from('loss_reports')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  const rows = Array.isArray(data) ? data : []
  return rows.map((row) => asReport(row as Record<string, unknown>, []))
}

export async function getLossReport(id: string): Promise<LossReport | null> {
  await assertCanViewLossReports()
  const { data, error } = await supabase.from('loss_reports').select('*').eq('id', id).maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) return null
  const mediaResult = await supabase
    .from('loss_report_media')
    .select('id, r2_key, kind')
    .eq('report_id', id)
    .order('created_at', { ascending: true })
  if (mediaResult.error) throw new Error(mediaResult.error.message)
  return asReport(data as Record<string, unknown>, asMedia(mediaResult.data))
}

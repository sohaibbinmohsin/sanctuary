import { supabase } from '@/shared/lib/supabase'

export type OpenPublicReportPhoto = {
  id: string
  r2_key: string | null
  created_at?: string
}

export type OpenPublicReport = {
  id: string
  report_number: string
  category: string
  species: string
  chief_complaint: string
  status: string
  location_area: string
  location_landmark: string | null
  city: string
  latitude: number | null
  longitude: number | null
  life_stage: string | null
  reporter_name: string | null
  reporter_phone: string | null
  reporter_cnic: string | null
  animal_count: number | null
  group_breakdown: string | null
  stage_logged_at: string | null
  created_at: string
  photos: OpenPublicReportPhoto[]
}

export async function listOpenPublicReports(
  orgId: string,
): Promise<OpenPublicReport[]> {
  if (!orgId || typeof supabase?.rpc !== 'function') return []
  const { data, error } = await supabase.rpc('list_open_public_reports', {
    p_org_id: orgId,
  })
  if (error) throw new Error(error.message)
  return Array.isArray(data) ? (data as OpenPublicReport[]) : []
}

export async function acceptPublicReport(
  reportId: string,
  orgId: string,
): Promise<{ claimed: boolean; reason?: string; report_id?: string; report_number?: string }> {
  if (typeof supabase?.rpc !== 'function') {
    return { claimed: false, reason: 'unavailable' }
  }
  const { data, error } = await supabase.rpc('accept_public_report', {
    p_report_id: reportId,
    p_org_id: orgId,
  })
  if (error) throw new Error(error.message)
  return (data ?? { claimed: false }) as {
    claimed: boolean
    reason?: string
    report_id?: string
    report_number?: string
  }
}

export async function declinePublicReport(
  reportId: string,
  orgId: string,
): Promise<{ declined: boolean }> {
  if (typeof supabase?.rpc !== 'function') {
    return { declined: false }
  }
  const { data, error } = await supabase.rpc('decline_public_report', {
    p_report_id: reportId,
    p_org_id: orgId,
  })
  if (error) throw new Error(error.message)
  return (data ?? { declined: true }) as { declined: boolean }
}

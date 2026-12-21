import { supabase } from '@/shared/lib/supabase'
import type { RescueReport } from '@/features/reports/domain/rescueReports'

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

export function openPublicReportToRescueReport(
  item: OpenPublicReport,
): RescueReport & {
  is_public_broadcast?: number
  is_public_trackable?: number
  photos?: OpenPublicReportPhoto[]
} {
  return {
    id: item.id,
    org_id: '',
    report_number: item.report_number,
    category: item.category,
    species: item.species,
    life_stage: item.life_stage,
    animal_count: item.animal_count ?? 1,
    group_breakdown: item.group_breakdown,
    chief_complaint: item.chief_complaint,
    status: 'logged',
    transport_type: null,
    disposition_type: null,
    animal_id: null,
    legal_notes: null,
    dismissal_reason: null,
    reporter_resumed_at: null,
    location_area: item.location_area,
    location_landmark: item.location_landmark,
    city: item.city,
    latitude: item.latitude,
    longitude: item.longitude,
    reporter_name: item.reporter_name,
    reporter_phone: item.reporter_phone,
    reporter_cnic: item.reporter_cnic,
    intake_source: 'public_form',
    stage_logged_at: item.stage_logged_at,
    stage_accepted_at: null,
    stage_dispatched_at: null,
    stage_attended_at: null,
    created_at: item.created_at,
    updated_at: item.created_at,
    archived: 0,
    is_public_broadcast: 1,
    is_public_trackable: 1,
    photos: item.photos,
  } as RescueReport & {
    is_public_broadcast?: number
    is_public_trackable?: number
    photos?: OpenPublicReportPhoto[]
  }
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

export async function getOpenPublicReportById(
  orgId: string,
  reportId: string,
): Promise<(RescueReport & { is_public_broadcast?: number; is_public_trackable?: number; photos?: OpenPublicReportPhoto[] }) | null> {
  if (!orgId || !reportId) return null
  const items = await listOpenPublicReports(orgId)
  const found = items.find((item) => item.id === reportId)
  return found ? openPublicReportToRescueReport(found) : null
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
  reason?: string | null,
): Promise<{ declined: boolean }> {
  if (typeof supabase?.rpc !== 'function') {
    return { declined: false }
  }
  const { data, error } = await supabase.rpc('decline_public_report', {
    p_report_id: reportId,
    p_org_id: orgId,
    p_reason: reason ?? null,
  })
  if (error) throw new Error(error.message)
  return (data ?? { declined: true }) as { declined: boolean }
}

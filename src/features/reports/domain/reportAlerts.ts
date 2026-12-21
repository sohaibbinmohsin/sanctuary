/** Shared rules for rescue-report Web Push alerts. Keep in sync with supabase/functions/report-alerts. */

export const ALERT_RECIPIENT_ROLES = ['admin', 'staff'] as const
export const PENDING_ALERT_HOURS = [2, 6] as const

export type ReportAlertKind = 'new' | 'pending_2h' | 'pending_6h'
export type PendingAlertKind = 'pending_2h' | 'pending_6h'

const PENDING_STATUSES = new Set(['logged', 'accepted', 'dispatched'])

export function isPendingReportStatus(status: string | null | undefined): boolean {
  return PENDING_STATUSES.has(String(status || '').toLowerCase())
}

export function shouldReceiveReportAlerts(role: string | null | undefined): boolean {
  return role === 'admin' || role === 'staff'
}

export function pendingAlertKindsDue(input: {
  ageHours: number
  alreadySent: string[]
}): PendingAlertKind[] {
  const sent = new Set(input.alreadySent)
  const due: PendingAlertKind[] = []
  if (input.ageHours >= 2 && !sent.has('pending_2h')) due.push('pending_2h')
  if (input.ageHours >= 6 && !sent.has('pending_6h')) due.push('pending_6h')
  return due
}

export function reportAlertCopy(input: {
  kind: ReportAlertKind
  reportNumber: string
  species?: string | null
}): { title: string; body: string; url: string } {
  const number = input.reportNumber.trim() || 'report'
  const species = (input.species || '').trim()
  const subject = species ? `${number} · ${species}` : number

  if (input.kind === 'new') {
    return {
      title: 'Sanctuary · New report',
      body: `A new rescue report ${subject} is waiting.`,
      url: '/reports',
    }
  }

  const hours = input.kind === 'pending_6h' ? 6 : 2
  return {
    title: 'Sanctuary · Pending case',
    body: `Case ${subject} is still pending after ${hours} hours.`,
    url: '/reports',
  }
}

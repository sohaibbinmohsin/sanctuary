// Deno Edge Function — Web Push alerts for new rescue reports and pending cases.
// Uses the same push_subscriptions + VAPID path as checklist-reminders.
// Recipients: organization admin and staff only (role in ('admin', 'staff')).
// Pending: status logged / accepted / dispatched, timed from stage_logged_at or created_at.
// Reminders fire once at 2 hours and once at 6 hours.
//
// Auth: Authorization Bearer SUPABASE_SERVICE_ROLE_KEY
// verify_jwt = false (cron / trigger invoke with the service role key)
//
// Body or query: { mode: 'dispatch' } processes outbox new-report alerts and pending reminders.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1'
import webpush from 'npm:web-push@3.6.7'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
}

function jsonResponse(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

type ReportRow = {
  id: string
  org_id: string | null
  report_number: string
  species: string | null
  status: string
  city: string | null
  archived: boolean | null
  is_public_broadcast: boolean | null
  stage_logged_at: string | null
  created_at: string
}

type PushSub = {
  endpoint: string
  p256dh: string
  auth: string
  user_id: string
}

function isPendingStatus(status: string): boolean {
  return status === 'logged' || status === 'accepted' || status === 'dispatched'
}

function pendingKindsDue(ageHours: number, alreadySent: Set<string>): Array<'pending_2h' | 'pending_6h'> {
  const due: Array<'pending_2h' | 'pending_6h'> = []
  if (ageHours >= 2 && !alreadySent.has('pending_2h')) due.push('pending_2h')
  if (ageHours >= 6 && !alreadySent.has('pending_6h')) due.push('pending_6h')
  return due
}

function alertCopy(
  kind: 'new' | 'pending_2h' | 'pending_6h',
  reportNumber: string,
  species: string | null,
): { title: string; body: string; url: string } {
  const number = reportNumber.trim() || 'report'
  const speciesLabel = (species || '').trim()
  const subject = speciesLabel ? `${number} · ${speciesLabel}` : number
  if (kind === 'new') {
    return {
      title: 'Sanctuary · New report',
      body: `A new rescue report ${subject} is waiting.`,
      url: '/reports',
    }
  }
  const hours = kind === 'pending_6h' ? 6 : 2
  return {
    title: 'Sanctuary · Pending case',
    body: `Case ${subject} is still pending after ${hours} hours.`,
    url: '/reports',
  }
}

function ageHours(report: ReportRow, nowMs: number): number {
  const start = Date.parse(report.stage_logged_at || report.created_at)
  if (Number.isNaN(start)) return 0
  return Math.max(0, (nowMs - start) / (1000 * 60 * 60))
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (req.method !== 'GET' && req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  const serviceRole = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim()
  const auth = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim()
  if (!serviceRole || !auth || auth !== serviceRole) {
    return jsonResponse({ error: 'Unauthorized' }, 401)
  }

  const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY')?.trim()
  const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY')?.trim()
  const vapidSubject = Deno.env.get('VAPID_SUBJECT')?.trim()
  if (!vapidPublic || !vapidPrivate || !vapidSubject) {
    return jsonResponse(
      { error: 'VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT required' },
      500,
    )
  }
  webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate)

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    serviceRole,
  )

  const { data: orgs, error: orgsError } = await admin
    .from('organizations')
    .select('id, service_cities, enabled_modules')
  if (orgsError) {
    console.error(orgsError)
    return jsonResponse({ error: 'Failed to load organizations' }, 500)
  }

  const coveringOrgs = (city: string | null) =>
    (orgs ?? []).filter((org: { id: string; service_cities: string[] | null; enabled_modules: string | null }) => {
      const modules = org.enabled_modules || ''
      if (!modules.includes('"reports"') && !modules.includes('reports')) return false
      const cities = org.service_cities ?? []
      return cities.some((c) => c.trim().toLowerCase() === (city || '').trim().toLowerCase())
    })

  async function recipientSubs(orgId: string): Promise<PushSub[]> {
    const { data: members, error: memberError } = await admin
      .from('org_members')
      .select('user_id, role')
      .eq('org_id', orgId)
    if (memberError) throw memberError
    const userIds = (members ?? [])
      .filter((m: { role: string }) => m.role === 'admin' || m.role === 'staff')
      .map((m: { user_id: string }) => m.user_id)
    if (userIds.length === 0) return []

    const { data: subs, error: subsError } = await admin
      .from('push_subscriptions')
      .select('endpoint, p256dh, auth, user_id')
      .eq('org_id', orgId)
      .in('user_id', userIds)
    if (subsError) throw subsError
    return (subs ?? []) as PushSub[]
  }

  async function alreadySent(reportId: string, orgId: string): Promise<Set<string>> {
    const { data, error } = await admin
      .from('report_alert_sends')
      .select('kind')
      .eq('report_id', reportId)
      .eq('org_id', orgId)
    if (error) throw error
    return new Set((data ?? []).map((row: { kind: string }) => row.kind))
  }

  async function markSent(reportId: string, orgId: string, kind: string) {
    const { error } = await admin.from('report_alert_sends').upsert(
      { report_id: reportId, org_id: orgId, kind },
      { onConflict: 'report_id,org_id,kind' },
    )
    if (error) throw error
  }

  let sent = 0
  let failed = 0

  async function sendToOrg(
    orgId: string,
    report: ReportRow,
    kind: 'new' | 'pending_2h' | 'pending_6h',
  ) {
    const sentKinds = await alreadySent(report.id, orgId)
    if (sentKinds.has(kind)) return
    const copy = alertCopy(kind, report.report_number, report.species)
    const payload = JSON.stringify({
      title: copy.title,
      body: copy.body,
      url: copy.url,
      data: { url: copy.url },
    })
    const subscriptions = await recipientSubs(orgId)
    for (const sub of subscriptions) {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          payload,
          { TTL: 60 * 60 * 6 },
        )
        sent += 1
      } catch (err) {
        console.error('Web Push failed for subscription', sub.endpoint, err)
        failed += 1
      }
    }
    await markSent(report.id, orgId, kind)
  }

  function targetOrgIds(report: ReportRow): string[] {
    if (report.org_id) return [report.org_id]
    if (report.is_public_broadcast) {
      return coveringOrgs(report.city).map((o: { id: string }) => o.id)
    }
    return []
  }

  const { data: outbox, error: outboxError } = await admin
    .from('report_alert_outbox')
    .select('id, report_id')
    .is('processed_at', null)
    .order('created_at', { ascending: true })
    .limit(100)
  if (outboxError) {
    console.error(outboxError)
    return jsonResponse({ error: 'Failed to load report_alert_outbox' }, 500)
  }

  for (const item of outbox ?? []) {
    const { data: report, error: reportError } = await admin
      .from('rescue_reports')
      .select(
        'id, org_id, report_number, species, status, city, archived, is_public_broadcast, stage_logged_at, created_at',
      )
      .eq('id', item.report_id)
      .maybeSingle()
    if (reportError) {
      console.error(reportError)
      failed += 1
      continue
    }
    if (report && !report.archived) {
      for (const orgId of targetOrgIds(report as ReportRow)) {
        try {
          await sendToOrg(orgId, report as ReportRow, 'new')
        } catch (err) {
          console.error(err)
          failed += 1
        }
      }
    }
    await admin
      .from('report_alert_outbox')
      .update({ processed_at: new Date().toISOString() })
      .eq('id', item.id)
  }

  const { data: pendingReports, error: pendingError } = await admin
    .from('rescue_reports')
    .select(
      'id, org_id, report_number, species, status, city, archived, is_public_broadcast, stage_logged_at, created_at',
    )
    .in('status', ['logged', 'accepted', 'dispatched'])
    .eq('archived', false)
  if (pendingError) {
    console.error(pendingError)
    return jsonResponse({ error: 'Failed to load pending reports' }, 500)
  }

  const nowMs = Date.now()
  for (const report of (pendingReports ?? []) as ReportRow[]) {
    if (!isPendingStatus(report.status)) continue
    const hours = ageHours(report, nowMs)
    if (hours < 2) continue
    for (const orgId of targetOrgIds(report)) {
      try {
        const sentKinds = await alreadySent(report.id, orgId)
        for (const kind of pendingKindsDue(hours, sentKinds)) {
          await sendToOrg(orgId, report, kind)
        }
      } catch (err) {
        console.error(err)
        failed += 1
      }
    }
  }

  return jsonResponse({ ok: true, sent, failed }, 200)
})

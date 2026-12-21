import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'

describe('report alerts migration and production schedule path', () => {
  it('adds alert send tracking, public rejection fields, and resume RPC', () => {
    const migrationPath = resolve(
      process.cwd(),
      'supabase/migrations/20261221130000_report_alerts_and_resume.sql',
    )
    expect(existsSync(migrationPath)).toBe(true)
    const sql = readFileSync(migrationPath, 'utf8')

    expect(sql).toContain('report_alert_sends')
    expect(sql).toContain('pending_2h')
    expect(sql).toContain('pending_6h')
    expect(sql).toContain('resume_public_report')
    expect(sql).toContain('dismissal_reason')
    expect(sql).toContain('get_public_report_by_number')
    expect(sql).toContain('report_alert_outbox')
  })

  it('returns unclaimed public reports without reading an unassigned org record', () => {
    const sql = readFileSync(
      resolve(process.cwd(), 'supabase/migrations/20261221130000_report_alerts_and_resume.sql'),
      'utf8',
    )
    expect(sql).not.toContain('coalesce(v_org.name')
    expect(sql).toContain('v_org_name')
    expect(sql).toContain('dismissal_reason')
  })

  it('stores a public decline reason and cancels the case when no eligible org remains', () => {
    const sql = readFileSync(
      resolve(process.cwd(), 'supabase/migrations/20261221130000_report_alerts_and_resume.sql'),
      'utf8',
    )
    expect(sql).toContain('decline_public_report')
    expect(sql).toContain('p_reason')
    expect(sql).toContain('dismissal_reason')
    expect(sql).toMatch(/delete from public\.report_declines/i)
  })

  it('keeps the production deploy workflow valid and limited to main', () => {
    const workflow = readFileSync(
      resolve(process.cwd(), '.github/workflows/supabase-production.yml'),
      'utf8',
    )
    expect(workflow).toMatch(/branches:\s*\[main\]/)
    expect(workflow).toContain("github.ref != 'refs/heads/main'")
    expect(workflow).toContain('Refuse production deploy from non-main refs')

    const unindentedPython = workflow
      .split('\n')
      .some((line) => /^(import |keys = |def |print\()/.test(line))
    expect(unindentedPython).toBe(false)
  })

  it('deploys the report-alerts function and schedules cron from the production GitHub Action', () => {
    const workflow = readFileSync(
      resolve(process.cwd(), '.github/workflows/supabase-production.yml'),
      'utf8',
    )
    expect(workflow).toContain('report-alerts')
    expect(workflow).toContain('scripts/schedule-report-alerts-cron.py')
    expect(workflow).toContain('checklist reminder cron')

    const scheduleScript = readFileSync(
      resolve(process.cwd(), 'scripts/schedule-report-alerts-cron.py'),
      'utf8',
    )
    expect(scheduleScript).toContain('cron.schedule')
    expect(scheduleScript).toContain('sanctuary-report-alerts')
    expect(scheduleScript).toContain('checklist-reminders')

    const config = readFileSync(resolve(process.cwd(), 'supabase/config.toml'), 'utf8')
    expect(config).toContain('[functions.report-alerts]')

    const fn = readFileSync(
      resolve(process.cwd(), 'supabase/functions/report-alerts/index.ts'),
      'utf8',
    )
    expect(fn).toContain('push_subscriptions')
    expect(fn).toContain("role in ('admin', 'staff')")
    expect(fn).not.toMatch(/reporter_name|reporter_phone|reporter_cnic/)
  })
})

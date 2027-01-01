import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('loss reports access migration', () => {
  it('restricts loss report reads to sohaibbinmohsin@gmail.com in RLS and the public lookup RPC', () => {
    const migrationPath = resolve(
      process.cwd(),
      'supabase/migrations/20261222010000_loss_reports_owner_access.sql',
    )
    expect(existsSync(migrationPath)).toBe(true)
    const sql = readFileSync(migrationPath, 'utf8')

    expect(sql).toMatch(/sohaibbinmohsin@gmail\.com/)
    expect(sql).toMatch(/auth\.jwt\(\)\s*->>\s*'email'/)
    expect(sql).toMatch(/drop policy if exists loss_reports_staff_select/)
    expect(sql).toMatch(/drop policy if exists loss_report_media_staff_select/)
    expect(sql).toMatch(/create policy loss_reports_staff_select/)
    expect(sql).toMatch(/create policy loss_report_media_staff_select/)
    expect(sql).toMatch(
      /revoke execute on function public\.get_public_loss_report_by_number\(text\) from anon, authenticated/i,
    )
    expect(sql).not.toMatch(/org_members/)
  })
})

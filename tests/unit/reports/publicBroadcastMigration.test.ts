import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'
import { AppSchema } from '@/features/sync/powersync/schema'

describe('public report broadcast migration & schema', () => {
  it('defines multi-city orgs, nullable org_id broadcast columns, report_declines, and RPCs in migration', () => {
    const migrationPath = resolve(
      process.cwd(),
      'supabase/migrations/20261216000000_public_report_broadcast.sql',
    )
    expect(existsSync(migrationPath)).toBe(true)
    const sql = readFileSync(migrationPath, 'utf8')

    expect(sql).toContain('service_cities')
    expect(sql).toContain("array['Lahore']")
    expect(sql).toContain('is_public_broadcast')
    expect(sql).toContain('is_public_trackable')
    expect(sql).toContain('create table if not exists public.report_declines')
    expect(sql).toContain('list_open_public_reports')
    expect(sql).toContain('accept_public_report')
    expect(sql).toContain('decline_public_report')
    expect(sql).toContain('enable_report_public_tracking')
    expect(sql).toContain('get_public_report_by_number')
    expect(sql).toContain('public_report_number_seq')
  })

  it('includes service_cities and broadcast/tracking columns in PowerSync schema', () => {
    const orgTable = AppSchema.tables.find((t) => t.name === 'organizations')
    const reportsTable = AppSchema.tables.find((t) => t.name === 'rescue_reports')
    expect(orgTable?.columns.some((c) => c.name === 'service_cities')).toBe(true)
    expect(reportsTable?.columns.some((c) => c.name === 'is_public_broadcast')).toBe(true)
    expect(reportsTable?.columns.some((c) => c.name === 'is_public_trackable')).toBe(true)
  })
})

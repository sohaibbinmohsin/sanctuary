import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'
import { AppSchema } from '@/features/sync/powersync/schema'

describe('donors migration', () => {
  const migrationPath = resolve(
    process.cwd(),
    'supabase/migrations/20261221120000_donors.sql',
  )

  it('creates org-scoped donor tables, donor_id, RLS, and powersync publication membership', () => {
    expect(existsSync(migrationPath)).toBe(true)
    const sql = readFileSync(migrationPath, 'utf8')

    expect(sql).toContain('create table if not exists public.membership_types')
    expect(sql).toContain('create table if not exists public.donors')
    expect(sql).toContain('create table if not exists public.donor_received_months')
    expect(sql).toContain('add column if not exists donor_id')
    expect(sql).toContain("check (donor_id is null or direction = 'in')")
    expect(sql).toContain('alter table public.membership_types enable row level security')
    expect(sql).toContain('alter table public.donors enable row level security')
    expect(sql).toContain('alter table public.donor_received_months enable row level security')
    expect(sql).toContain('membership_types_all')
    expect(sql).toContain('donors_all')
    expect(sql).toContain('donor_received_months_all')
    expect(sql).toContain('org_id in (select public.user_org_ids())')
    expect(sql).toContain('alter publication powersync add table')
    expect(sql).toContain('public.membership_types')
    expect(sql).toContain('public.donors')
    expect(sql).toContain('public.donor_received_months')
    expect(sql).not.toMatch(/create policy .* on public\.donors .* to anon/i)
  })

  it('includes donor tables and ledger donor_id in the PowerSync schema', () => {
    const membership = AppSchema.tables.find((t) => t.name === 'membership_types')
    const donors = AppSchema.tables.find((t) => t.name === 'donors')
    const months = AppSchema.tables.find((t) => t.name === 'donor_received_months')
    const ledger = AppSchema.tables.find((t) => t.name === 'ledger_entries')
    expect(membership?.columns.some((c) => c.name === 'archived')).toBe(true)
    expect(donors?.columns.some((c) => c.name === 'display_name')).toBe(true)
    expect(months?.columns.some((c) => c.name === 'month')).toBe(true)
    expect(ledger?.columns.some((c) => c.name === 'donor_id')).toBe(true)
  })

  it('syncs donor tables on sanctuary_org_data and leaves sync-rules.yaml unused', () => {
    const streams = readFileSync(
      resolve(process.cwd(), 'powersync/sync-streams.yaml'),
      'utf8',
    )
    expect(streams).toContain('SELECT * FROM membership_types WHERE org_id IN user_orgs')
    expect(streams).toContain('SELECT * FROM donors WHERE org_id IN user_orgs')
    expect(streams).toContain(
      'SELECT * FROM donor_received_months WHERE org_id IN user_orgs',
    )
    const rules = readFileSync(
      resolve(process.cwd(), 'powersync/sync-rules.yaml'),
      'utf8',
    )
    expect(rules).not.toContain('membership_types')
    expect(rules).not.toContain('donor_received_months')
  })
})

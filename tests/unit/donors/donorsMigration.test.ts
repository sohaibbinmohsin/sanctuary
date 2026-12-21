import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'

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
})

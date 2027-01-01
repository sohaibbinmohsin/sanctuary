import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'

describe('public-shelter donor privacy', () => {
  it('does not select donor tables or donor_id', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'supabase/functions/public-shelter/index.ts'),
      'utf8',
    )
    expect(source).not.toContain('donor_id')
    expect(source).not.toContain('from(\'donors\')')
    expect(source).not.toContain('membership_types')
    expect(source).not.toContain('donor_received_months')
    expect(source).toContain(
      "select('id, direction, amount_cents, currency, entry_date, notes, animal_id, is_anonymous, hide_from_public, category:ledger_categories!ledger_entries_category_id_fkey ( label )')",
    )
  })
})

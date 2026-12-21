import { describe, expect, it, vi } from 'vitest'

vi.mock('@/features/ledger/domain/attachments', () => ({
  deleteAttachmentsForEntry: vi.fn(async () => undefined),
}))

import {
  addLedgerEntry,
  deleteLedgerEntry,
  updateLedgerEntry,
} from '@/features/ledger/domain/ledger'
import type { SanctuaryDb } from '@/shared/lib/db'

function mockDb(donor: { id: string; org_id: string } | null) {
  const executed: { sql: string; params?: unknown[] }[] = []
  const db = {
    execute: vi.fn(async (sql: string, params?: unknown[]) => {
      executed.push({ sql, params })
    }),
    getAll: vi.fn(async () => []),
    getOptional: vi.fn(async (sql: string) => {
      if (sql.includes('FROM donors')) return donor
      if (sql.includes('FROM ledger_entries')) {
        return { hide_from_public: 0, donor_id: donor?.id ?? null }
      }
      return null
    }),
    writeTransaction: vi.fn(),
  }
  return { db: db as unknown as SanctuaryDb, executed }
}

describe('ledger donor link', () => {
  it('writes donor_id on a money-in entry', async () => {
    const { db, executed } = mockDb({ id: 'donor-1', org_id: 'org-1' })
    const entry = await addLedgerEntry(db, {
      orgId: 'org-1',
      categoryId: 'cat-in',
      direction: 'in',
      amountCents: 500000,
      donorId: 'donor-1',
    })
    expect(entry.donor_id).toBe('donor-1')
    expect(
      executed.some(
        (e) =>
          e.sql.includes('INSERT INTO ledger_entries') &&
          e.params?.includes('donor-1'),
      ),
    ).toBe(true)
  })

  it('clears donor_id on money out even if a donor was picked', async () => {
    const { db } = mockDb({ id: 'donor-1', org_id: 'org-1' })
    const entry = await addLedgerEntry(db, {
      orgId: 'org-1',
      categoryId: 'cat-out',
      direction: 'out',
      amountCents: 1000,
      donorId: 'donor-1',
    })
    expect(entry.donor_id).toBeNull()
  })

  it('rejects a donor from another org', async () => {
    const { db } = mockDb({ id: 'donor-1', org_id: 'org-2' })
    await expect(
      addLedgerEntry(db, {
        orgId: 'org-1',
        categoryId: 'cat-in',
        direction: 'in',
        amountCents: 500000,
        donorId: 'donor-1',
      }),
    ).rejects.toThrow('Donor not found.')
  })

  it('clears the link on update when the category is money out', async () => {
    const { db, executed } = mockDb({ id: 'donor-1', org_id: 'org-1' })
    await updateLedgerEntry(db, 'entry-1', {
      categoryId: 'cat-out',
      direction: 'out',
      amountCents: 1000,
      entryDate: '2026-12-21',
      donorId: 'donor-1',
    })
    const update = executed.find((e) => e.sql.includes('UPDATE ledger_entries'))
    expect(update?.params).toContain(null)
  })

  it('deleting a gift leaves the donor row untouched', async () => {
    const { db, executed } = mockDb({ id: 'donor-1', org_id: 'org-1' })
    await deleteLedgerEntry(db, 'entry-1')
    expect(executed.some((e) => e.sql.includes('DELETE FROM ledger_entries'))).toBe(
      true,
    )
    expect(executed.some((e) => e.sql.includes('DELETE FROM donors'))).toBe(false)
  })
})

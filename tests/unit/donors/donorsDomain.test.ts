import { describe, expect, it, vi } from 'vitest'
import {
  archiveDonor,
  createDonor,
  getDonor,
  listDonors,
  searchDonors,
  updateDonor,
} from '@/features/donors/domain/donors'
import type { SanctuaryDb } from '@/shared/lib/db'

type Row = Record<string, unknown>

function memoryDb() {
  const donors: Row[] = []
  const types: Row[] = [
    {
      id: 'type-1',
      org_id: 'org-1',
      label: 'Type One',
      archived: 0,
    },
    {
      id: 'type-other',
      org_id: 'org-2',
      label: 'Type Other',
      archived: 0,
    },
  ]
  const db = {
    getAll: vi.fn(async (sql: string, params?: unknown[]) => {
      if (sql.includes('FROM membership_types')) {
        return types.filter((t) => t.id === params?.[0] || t.org_id === params?.[0])
      }
      if (sql.includes('FROM donors')) {
        const orgId = params?.[0]
        let rows = donors.filter((d) => d.org_id === orgId)
        if (sql.includes('archived = 0')) rows = rows.filter((d) => d.archived === 0)
        if (sql.includes('LIKE')) {
          const q = String(params?.[1] ?? '')
            .replace(/%/g, '')
            .toLowerCase()
          rows = rows.filter((d) =>
            String(d.display_name).toLowerCase().includes(q),
          )
        }
        return rows.map((d) => ({
          ...d,
          membership_type_label:
            types.find((t) => t.id === d.membership_type_id)?.label ?? null,
        }))
      }
      return []
    }),
    getOptional: vi.fn(async (sql: string, params?: unknown[]) => {
      if (sql.includes('FROM membership_types')) {
        return types.find((t) => t.id === params?.[0]) ?? null
      }
      if (sql.includes('FROM donors')) {
        const row = donors.find((d) => d.id === params?.[0]) ?? null
        if (!row) return null
        return {
          ...row,
          membership_type_label:
            types.find((t) => t.id === row.membership_type_id)?.label ?? null,
        }
      }
      return null
    }),
    execute: vi.fn(async (sql: string, params?: unknown[]) => {
      if (sql.includes('INSERT INTO donors')) {
        donors.push({
          id: params?.[0],
          org_id: params?.[1],
          display_name: params?.[2],
          membership_type_id: params?.[3],
          monthly_amount_cents: params?.[4],
          currency: params?.[5],
          archived: 0,
          created_at: params?.[6],
          updated_at: params?.[7],
        })
      }
      if (sql.includes('UPDATE donors SET') && sql.includes('display_name')) {
        const row = donors.find((d) => d.id === params?.[5])
        if (row) {
          row.display_name = params?.[0]
          row.membership_type_id = params?.[1]
          row.monthly_amount_cents = params?.[2]
          row.currency = params?.[3]
          row.updated_at = params?.[4]
        }
      }
      if (sql.includes('UPDATE donors SET archived = 1')) {
        const row = donors.find((d) => d.id === params?.[1])
        if (row) row.archived = 1
      }
    }),
    writeTransaction: vi.fn(),
  }
  return { db: db as unknown as SanctuaryDb, donors }
}

describe('donors domain', () => {
  it('creates one profile for a two-person display name', async () => {
    const { db, donors } = memoryDb()
    const created = await createDonor(db, {
      orgId: 'org-1',
      displayName: 'Member A & Member B',
      membershipTypeId: 'type-1',
      monthlyAmountCents: 500000,
      currency: 'PKR',
    })
    expect(created.display_name).toBe('Member A & Member B')
    expect(donors).toHaveLength(1)
    const listed = await listDonors(db, 'org-1')
    expect(listed).toHaveLength(1)
    expect(listed[0]?.membership_type_label).toBe('Type One')
  })

  it('rejects an empty name and a non-positive monthly amount', async () => {
    const { db } = memoryDb()
    await expect(
      createDonor(db, {
        orgId: 'org-1',
        displayName: '   ',
        currency: 'PKR',
      }),
    ).rejects.toThrow('Enter a donor name.')
    await expect(
      createDonor(db, {
        orgId: 'org-1',
        displayName: 'Member A',
        monthlyAmountCents: 0,
        currency: 'PKR',
      }),
    ).rejects.toThrow('Monthly amount must be greater than zero.')
  })

  it('rejects a membership type from another org', async () => {
    const { db } = memoryDb()
    await expect(
      createDonor(db, {
        orgId: 'org-1',
        displayName: 'Member A',
        membershipTypeId: 'type-other',
        currency: 'PKR',
      }),
    ).rejects.toThrow('Membership type not found.')
  })

  it('hides archived donors from the list and search, and keeps detail reachable', async () => {
    const { db } = memoryDb()
    const created = await createDonor(db, {
      orgId: 'org-1',
      displayName: 'Member A',
      currency: 'PKR',
    })
    await archiveDonor(db, created.id)
    expect(await listDonors(db, 'org-1')).toHaveLength(0)
    expect(await searchDonors(db, 'org-1', 'Member')).toHaveLength(0)
    const detail = await getDonor(db, created.id)
    expect(detail?.display_name).toBe('Member A')
    expect(detail?.archived).toBe(1)
  })

  it('updates membership fields', async () => {
    const { db } = memoryDb()
    const created = await createDonor(db, {
      orgId: 'org-1',
      displayName: 'Member A',
      currency: 'PKR',
    })
    await updateDonor(db, created.id, {
      orgId: 'org-1',
      displayName: 'Member A',
      membershipTypeId: 'type-1',
      monthlyAmountCents: 250000,
      currency: 'PKR',
    })
    const detail = await getDonor(db, created.id)
    expect(detail?.membership_type_id).toBe('type-1')
    expect(detail?.monthly_amount_cents).toBe(250000)
  })
})

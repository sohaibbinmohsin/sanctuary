import { describe, expect, it, vi } from 'vitest'
import {
  archiveMembershipType,
  createMembershipType,
  listMembershipTypes,
  renameMembershipType,
  unarchiveMembershipType,
} from '@/features/donors/domain/membershipTypes'
import type { SanctuaryDb } from '@/shared/lib/db'

function memoryDb(initial: Array<Record<string, unknown>> = []) {
  const rows = [...initial]
  const db = {
    getAll: vi.fn(async (sql: string, params?: unknown[]) => {
      if (sql.includes('FROM membership_types')) {
        const orgId = params?.[0]
        const includeArchived = sql.includes('archived = 0') === false
        return rows.filter(
          (r) =>
            r.org_id === orgId && (includeArchived || r.archived === 0),
        )
      }
      return []
    }),
    getOptional: vi.fn(async () => null),
    execute: vi.fn(async (sql: string, params?: unknown[]) => {
      if (sql.includes('INSERT INTO membership_types')) {
        rows.push({
          id: params?.[0],
          org_id: params?.[1],
          label: params?.[2],
          archived: 0,
          created_at: params?.[3],
        })
      }
      if (sql.includes('UPDATE membership_types SET label')) {
        const row = rows.find((r) => r.id === params?.[1])
        if (row) row.label = params?.[0]
      }
      if (sql.includes('UPDATE membership_types SET archived = 1')) {
        const row = rows.find((r) => r.id === params?.[0])
        if (row) row.archived = 1
      }
      if (sql.includes('UPDATE membership_types SET archived = 0')) {
        const row = rows.find((r) => r.id === params?.[0])
        if (row) row.archived = 0
      }
    }),
    writeTransaction: vi.fn(),
  }
  return { db: db as unknown as SanctuaryDb, rows }
}

describe('membership types', () => {
  it('creates and lists active types for one org', async () => {
    const { db } = memoryDb()
    const created = await createMembershipType(db, {
      orgId: 'org-1',
      label: '  Type One  ',
    })
    expect(created.label).toBe('Type One')
    const listed = await listMembershipTypes(db, 'org-1')
    expect(listed).toHaveLength(1)
    expect(listed[0]?.label).toBe('Type One')
  })

  it('rejects a duplicate label case-insensitively', async () => {
    const { db } = memoryDb([
      {
        id: 't1',
        org_id: 'org-1',
        label: 'Type One',
        archived: 0,
        created_at: '2026-12-01T00:00:00.000Z',
      },
    ])
    await expect(
      createMembershipType(db, { orgId: 'org-1', label: 'type one' }),
    ).rejects.toThrow('That type already exists.')
  })

  it('archives a type so it leaves the active list', async () => {
    const { db } = memoryDb([
      {
        id: 't1',
        org_id: 'org-1',
        label: 'Type One',
        archived: 0,
        created_at: '2026-12-01T00:00:00.000Z',
      },
    ])
    await archiveMembershipType(db, 't1')
    expect(await listMembershipTypes(db, 'org-1')).toHaveLength(0)
    expect(await listMembershipTypes(db, 'org-1', true)).toHaveLength(1)
  })

  it('unarchives a hidden type so it returns to the active list', async () => {
    const { db } = memoryDb([
      {
        id: 't1',
        org_id: 'org-1',
        label: 'Type One',
        archived: 1,
        created_at: '2026-12-01T00:00:00.000Z',
      },
    ])
    await unarchiveMembershipType(db, 't1')
    expect(await listMembershipTypes(db, 'org-1')).toHaveLength(1)
  })

  it('renames a type', async () => {
    const { db, rows } = memoryDb([
      {
        id: 't1',
        org_id: 'org-1',
        label: 'Type One',
        archived: 0,
        created_at: '2026-12-01T00:00:00.000Z',
      },
    ])
    await renameMembershipType(db, 't1', 'Type Two')
    expect(rows[0]?.label).toBe('Type Two')
  })
})

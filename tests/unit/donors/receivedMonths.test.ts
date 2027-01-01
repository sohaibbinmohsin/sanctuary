import { describe, expect, it, vi } from 'vitest'
import {
  listReceivedMonths,
  monthsForDetail,
  recentMonthKeys,
  toggleReceivedMonth,
} from '@/features/donors/domain/receivedMonths'
import type { SanctuaryDb } from '@/shared/lib/db'

function memoryDb() {
  const rows: Array<Record<string, unknown>> = []
  const db = {
    getAll: vi.fn(async (sql: string, params?: unknown[]) => {
      if (sql.includes('FROM donor_received_months')) {
        return rows
          .filter((r) => r.donor_id === params?.[0])
          .map((r) => ({ month: r.month }))
      }
      return []
    }),
    getOptional: vi.fn(async (sql: string, params?: unknown[]) => {
      if (sql.includes('FROM donor_received_months')) {
        return (
          rows.find(
            (r) => r.donor_id === params?.[0] && r.month === params?.[1],
          ) ?? null
        )
      }
      return null
    }),
    execute: vi.fn(async (sql: string, params?: unknown[]) => {
      if (sql.includes('INSERT INTO donor_received_months')) {
        rows.push({
          id: params?.[0],
          org_id: params?.[1],
          donor_id: params?.[2],
          month: params?.[3],
          created_at: params?.[4],
        })
      }
      if (sql.includes('DELETE FROM donor_received_months')) {
        const idx = rows.findIndex(
          (r) => r.donor_id === params?.[0] && r.month === params?.[1],
        )
        if (idx >= 0) rows.splice(idx, 1)
      }
    }),
    writeTransaction: vi.fn(),
  }
  return { db: db as unknown as SanctuaryDb, rows }
}

describe('received months', () => {
  it('marks and unmarks a month uniquely per donor', async () => {
    const { db, rows } = memoryDb()
    expect(
      await toggleReceivedMonth(db, {
        orgId: 'org-1',
        donorId: 'donor-1',
        month: '2026-12',
      }),
    ).toBe('received')
    expect(await listReceivedMonths(db, 'donor-1')).toEqual(['2026-12'])
    expect(rows).toHaveLength(1)
    expect(
      await toggleReceivedMonth(db, {
        orgId: 'org-1',
        donorId: 'donor-1',
        month: '2026-12',
      }),
    ).toBe('cleared')
    expect(await listReceivedMonths(db, 'donor-1')).toEqual([])
  })

  it('does not change months when reasoning about gifts', async () => {
    const { db } = memoryDb()
    await toggleReceivedMonth(db, {
      orgId: 'org-1',
      donorId: 'donor-1',
      month: '2026-11',
    })
    expect(await listReceivedMonths(db, 'donor-1')).toEqual(['2026-11'])
  })

  it('shows the last 12 local calendar months plus stored months outside that window, newest first', () => {
    const now = new Date(2026, 11, 21)
    expect(recentMonthKeys(now, 12)[0]).toBe('2026-12')
    expect(recentMonthKeys(now, 12)).toHaveLength(12)
    expect(recentMonthKeys(now, 12)[11]).toBe('2026-01')
    expect(monthsForDetail(['2025-10', '2026-12'], now)).toEqual([
      '2026-12',
      '2026-11',
      '2026-10',
      '2026-09',
      '2026-08',
      '2026-07',
      '2026-06',
      '2026-05',
      '2026-04',
      '2026-03',
      '2026-02',
      '2026-01',
      '2025-10',
    ])
  })
})

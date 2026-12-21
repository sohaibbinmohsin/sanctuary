import type { SanctuaryDb } from '@/shared/lib/db'
import { localDateString } from '@/shared/lib/checklist/missedStreak'

const MONTH_PATTERN = /^\d{4}-\d{2}$/

function monthKey(date: Date): string {
  return localDateString(date).slice(0, 7)
}

export function recentMonthKeys(now = new Date(), count = 12): string[] {
  const keys: string[] = []
  for (let i = 0; i < count; i += 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    keys.push(monthKey(d))
  }
  return keys
}

export function monthsForDetail(stored: string[], now = new Date()): string[] {
  const window = new Set(recentMonthKeys(now, 12))
  const extra = stored.filter((month) => !window.has(month))
  return [...recentMonthKeys(now, 12), ...extra].sort((a, b) =>
    a < b ? 1 : a > b ? -1 : 0,
  )
}

export async function listReceivedMonths(
  db: SanctuaryDb,
  donorId: string,
): Promise<string[]> {
  const rows = await db.getAll<{ month: string }>(
    `SELECT month FROM donor_received_months WHERE donor_id = ? ORDER BY month DESC`,
    [donorId],
  )
  return rows.map((r) => r.month)
}

export async function toggleReceivedMonth(
  db: SanctuaryDb,
  input: { orgId: string; donorId: string; month: string },
): Promise<'received' | 'cleared'> {
  if (!MONTH_PATTERN.test(input.month)) {
    throw new Error('Month must be YYYY-MM.')
  }
  const existing = await db.getOptional<{ id: string }>(
    `SELECT id FROM donor_received_months WHERE donor_id = ? AND month = ?`,
    [input.donorId, input.month],
  )
  if (existing) {
    await db.execute(
      `DELETE FROM donor_received_months WHERE donor_id = ? AND month = ?`,
      [input.donorId, input.month],
    )
    return 'cleared'
  }
  await db.execute(
    `INSERT INTO donor_received_months (id, org_id, donor_id, month, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      input.orgId,
      input.donorId,
      input.month,
      new Date().toISOString(),
    ],
  )
  return 'received'
}

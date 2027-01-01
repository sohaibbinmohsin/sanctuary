import type { SanctuaryDb } from '@/shared/lib/db'
import { supabase } from '@/shared/lib/supabase'
import type {
  LedgerCategoryRecord,
  LedgerEntryRecord,
} from '@/features/sync/powersync/schema'

export type LedgerDirection = 'in' | 'out'

export type AddLedgerEntryInput = {
  orgId: string
  categoryId: string
  direction: LedgerDirection
  amountCents: number
  currency?: CurrencyCode
  entryDate?: string
  notes?: string
  animalId?: string
  donorId?: string
  /** Donations only — hide donor identity on the public page. */
  isAnonymous?: boolean
  /** Hide this entry from the public shelter page. Defaults to 0. */
  hideFromPublic?: boolean
}

export type UpdateLedgerEntryInput = {
  categoryId: string
  direction: LedgerDirection
  amountCents: number
  currency?: CurrencyCode
  entryDate: string
  notes?: string
  animalId?: string | null
  donorId?: string | null
  isAnonymous?: boolean
  hideFromPublic?: boolean
}

export type CurrencyCode = 'PKR' | 'USD'

export function toCents(amount: number): number {
  return Math.round(amount * 100)
}

export function pkrToCents(amount: number): number {
  return toCents(amount)
}

export function currencySymbol(currency: CurrencyCode = 'PKR'): string {
  return currency === 'USD' ? 'USD' : 'PKR'
}

export function formatCurrencyAmount(
  cents: number,
  currency: CurrencyCode = 'PKR',
): string {
  const absVal = Math.abs(cents) / 100
  return absVal.toLocaleString(undefined, {
    minimumFractionDigits: currency === 'USD' ? 2 : 0,
    maximumFractionDigits: 2,
  })
}

export function formatCurrency(
  cents: number,
  currency: CurrencyCode = 'PKR',
): string {
  const isNegative = cents < 0
  const formattedAmount = formatCurrencyAmount(cents, currency)
  const prefix = isNegative ? '-' : ''
  const code = currency === 'USD' ? 'USD' : 'PKR'
  return `${prefix}${code} ${formattedAmount}`
}

export function formatPkrAmount(cents: number): string {
  return formatCurrencyAmount(cents, 'PKR')
}

export function formatPkr(cents: number): string {
  return formatCurrency(cents, 'PKR')
}

export async function ensureDefaultLedgerCategories(
  db: SanctuaryDb,
  orgId: string,
): Promise<LedgerCategoryRecord[]> {
  const existing = await db.getAll<LedgerCategoryRecord>(
    `SELECT * FROM ledger_categories WHERE org_id = ? AND archived = 0 ORDER BY label ASC`,
    [orgId],
  )
  if (existing.length > 0) return existing

  try {
    const { data } = await supabase
      .from('ledger_categories')
      .select('id, org_id, label, direction, archived, created_at')
      .eq('org_id', orgId)
      .eq('archived', false)
      .order('label', { ascending: true })

    if (data && data.length > 0) {
      if (db.writeTransaction) {
        await db.writeTransaction(async (tx) => {
          for (const c of data) {
            await tx.execute(
              `INSERT OR REPLACE INTO ledger_categories
                (id, org_id, label, direction, archived, created_at)
               VALUES (?, ?, ?, ?, ?, ?)`,
              [
                c.id,
                c.org_id,
                c.label,
                c.direction,
                c.archived ? 1 : 0,
                c.created_at ?? new Date().toISOString(),
              ],
            )
          }
        })
      } else {
        for (const c of data) {
          await db.execute(
            `INSERT OR REPLACE INTO ledger_categories
              (id, org_id, label, direction, archived, created_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
              c.id,
              c.org_id,
              c.label,
              c.direction,
              c.archived ? 1 : 0,
              c.created_at ?? new Date().toISOString(),
            ],
          )
        }
      }
      return await db.getAll<LedgerCategoryRecord>(
        `SELECT * FROM ledger_categories WHERE org_id = ? AND archived = 0 ORDER BY label ASC`,
        [orgId],
      )
    }
  } catch (err) {
    console.warn('ensureDefaultLedgerCategories: supabase fetch failed', err)
  }

  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  if (typeof db.execute === 'function') {
    await db.execute(
      `INSERT OR REPLACE INTO ledger_categories (id, org_id, label, direction, archived, created_at)
       VALUES (?, ?, 'Food', 'out', 0, ?)`,
      [id, orgId, now],
    )
  } else if (typeof db.writeTransaction === 'function') {
    await db.writeTransaction(async (tx) => {
      await tx.execute(
        `INSERT OR REPLACE INTO ledger_categories (id, org_id, label, direction, archived, created_at)
         VALUES (?, ?, 'Food', 'out', 0, ?)`,
        [id, orgId, now],
      )
    })
  }

  void supabase
    .from('ledger_categories')
    .insert({
      id,
      org_id: orgId,
      label: 'Food',
      direction: 'out',
      archived: false,
    })
    .then(({ error }) => {
      if (error)
        console.warn('ensureDefaultLedgerCategories insert failed:', error.message)
    })

  return await db.getAll<LedgerCategoryRecord>(
    `SELECT * FROM ledger_categories WHERE org_id = ? AND archived = 0 ORDER BY label ASC`,
    [orgId],
  )
}

export async function listLedgerCategories(
  db: SanctuaryDb,
  orgId: string,
  includeArchived = false,
): Promise<LedgerCategoryRecord[]> {
  if (includeArchived) {
    const all = await db.getAll<LedgerCategoryRecord>(
      `SELECT * FROM ledger_categories WHERE org_id = ? ORDER BY label ASC`,
      [orgId],
    )
    if (all.length === 0) {
      return ensureDefaultLedgerCategories(db, orgId)
    }
    return all
  }
  const active = await db.getAll<LedgerCategoryRecord>(
    `SELECT * FROM ledger_categories WHERE org_id = ? AND archived = 0 ORDER BY label ASC`,
    [orgId],
  )
  if (active.length === 0) {
    return ensureDefaultLedgerCategories(db, orgId)
  }
  return active
}

export async function createLedgerCategory(
  db: SanctuaryDb,
  input: { orgId: string; label: string; direction: LedgerDirection },
): Promise<LedgerCategoryRecord> {
  const label = input.label.trim()
  const existing = await listLedgerCategories(db, input.orgId, true)
  const duplicate = existing.some(
    (c) => (c.label ?? '').trim().toLowerCase() === label.toLowerCase(),
  )
  if (duplicate) {
    throw new Error('That category already exists.')
  }
  const id = crypto.randomUUID()
  const created_at = new Date().toISOString()
  await db.execute(
    `INSERT INTO ledger_categories (id, org_id, label, direction, archived, created_at)
     VALUES (?, ?, ?, ?, 0, ?)`,
    [id, input.orgId, label, input.direction, created_at],
  )
  return {
    id,
    org_id: input.orgId,
    label,
    direction: input.direction,
    archived: 0,
    created_at,
  }
}

export async function renameLedgerCategory(
  db: SanctuaryDb,
  id: string,
  label: string,
): Promise<void> {
  await db.execute(`UPDATE ledger_categories SET label = ? WHERE id = ?`, [
    label.trim(),
    id,
  ])
}

export async function setLedgerCategoryDirection(
  db: SanctuaryDb,
  id: string,
  direction: LedgerDirection,
): Promise<void> {
  await db.execute(`UPDATE ledger_categories SET direction = ? WHERE id = ?`, [
    direction,
    id,
  ])
}

export async function archiveLedgerCategory(
  db: SanctuaryDb,
  id: string,
): Promise<void> {
  await db.execute(`UPDATE ledger_categories SET archived = 1 WHERE id = ?`, [
    id,
  ])
}

export async function unarchiveLedgerCategory(
  db: SanctuaryDb,
  id: string,
): Promise<void> {
  await db.execute(`UPDATE ledger_categories SET archived = 0 WHERE id = ?`, [
    id,
  ])
}

async function resolveDonorId(
  db: SanctuaryDb,
  orgId: string,
  direction: LedgerDirection,
  donorId: string | null | undefined,
): Promise<string | null> {
  if (direction !== 'in' || !donorId) return null
  const donor = await db.getOptional<{ id: string; org_id: string }>(
    `SELECT id, org_id FROM donors WHERE id = ?`,
    [donorId],
  )
  if (!donor || donor.org_id !== orgId) {
    throw new Error('Donor not found.')
  }
  return donor.id
}

export async function addLedgerEntry(
  db: SanctuaryDb,
  input: AddLedgerEntryInput,
): Promise<LedgerEntryRecord> {
  if (input.amountCents <= 0) {
    throw new Error('Amount must be greater than zero')
  }
  const id = crypto.randomUUID()
  const created_at = new Date().toISOString()
  const entry_date = input.entryDate ?? created_at.slice(0, 10)
  const currency: CurrencyCode = input.currency === 'USD' ? 'USD' : 'PKR'
  const isAnonymous =
    input.direction === 'in' && input.isAnonymous ? 1 : 0
  const hideFromPublic = input.hideFromPublic ? 1 : 0
  const donor_id = await resolveDonorId(
    db,
    input.orgId,
    input.direction,
    input.donorId,
  )

  await db.execute(
    `INSERT INTO ledger_entries (
      id, org_id, category_id, direction, amount_cents, currency, entry_date, notes, animal_id, donor_id, is_anonymous, hide_from_public, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.orgId,
      input.categoryId,
      input.direction,
      input.amountCents,
      currency,
      entry_date,
      input.notes?.trim() || null,
      input.animalId ?? null,
      donor_id,
      isAnonymous,
      hideFromPublic,
      created_at,
    ],
  )

  return {
    id,
    org_id: input.orgId,
    category_id: input.categoryId,
    direction: input.direction,
    amount_cents: input.amountCents,
    currency,
    entry_date,
    notes: input.notes?.trim() || null,
    animal_id: input.animalId ?? null,
    donor_id,
    is_anonymous: isAnonymous,
    hide_from_public: hideFromPublic,
    created_at,
  }
}

export async function getLedgerEntry(
  db: SanctuaryDb,
  id: string,
): Promise<(LedgerEntryRecord & { category_label?: string | null }) | null> {
  return db.getOptional(
    `SELECT e.*, c.label as category_label
     FROM ledger_entries e
     LEFT JOIN ledger_categories c ON c.id = e.category_id
     WHERE e.id = ?`,
    [id],
  )
}

export async function updateLedgerEntry(
  db: SanctuaryDb,
  id: string,
  input: UpdateLedgerEntryInput,
): Promise<void> {
  if (input.amountCents <= 0) {
    throw new Error('Amount must be greater than zero')
  }
  const isAnonymous =
    input.direction === 'in' && input.isAnonymous ? 1 : 0
  const currency: CurrencyCode = input.currency === 'USD' ? 'USD' : 'PKR'
  const current = await getLedgerEntry(db, id)
  const donor_id = await resolveDonorId(
    db,
    current?.org_id ?? '',
    input.direction,
    input.donorId,
  )
  const hideFromPublic =
    input.hideFromPublic === undefined
      ? (current?.hide_from_public ?? 0)
      : input.hideFromPublic
        ? 1
        : 0
  await db.execute(
    `UPDATE ledger_entries SET
      category_id = ?,
      direction = ?,
      amount_cents = ?,
      currency = ?,
      entry_date = ?,
      notes = ?,
      animal_id = ?,
      donor_id = ?,
      is_anonymous = ?,
      hide_from_public = ?
     WHERE id = ?`,
    [
      input.categoryId,
      input.direction,
      input.amountCents,
      currency,
      input.entryDate,
      input.notes?.trim() || null,
      input.animalId ?? null,
      donor_id,
      isAnonymous,
      hideFromPublic,
      id,
    ],
  )
}

export async function listLedgerEntries(
  db: SanctuaryDb,
  orgId: string,
): Promise<(LedgerEntryRecord & { category_label?: string | null })[]> {
  return db.getAll(
    `SELECT e.*, c.label as category_label
     FROM ledger_entries e
     LEFT JOIN ledger_categories c ON c.id = e.category_id
     WHERE e.org_id = ?
     ORDER BY e.entry_date DESC, e.created_at DESC`,
    [orgId],
  )
}

export async function listGiftsForDonor(
  db: SanctuaryDb,
  orgId: string,
  donorId: string,
): Promise<(LedgerEntryRecord & { category_label?: string | null })[]> {
  return db.getAll(
    `SELECT e.*, c.label as category_label
     FROM ledger_entries e
     LEFT JOIN ledger_categories c ON c.id = e.category_id
     WHERE e.org_id = ? AND e.donor_id = ? AND e.direction = 'in'
     ORDER BY e.entry_date DESC, e.created_at DESC`,
    [orgId, donorId],
  )
}

export async function deleteLedgerEntry(
  db: SanctuaryDb,
  id: string,
): Promise<void> {
  const { deleteAttachmentsForEntry } = await import(
    '@/features/ledger/domain/attachments'
  )
  await deleteAttachmentsForEntry(db, id)
  await db.execute(`DELETE FROM ledger_entries WHERE id = ?`, [id])
}

export async function sumLedger(
  db: SanctuaryDb,
  orgId: string,
  range: { from?: string; to?: string } = {},
): Promise<{ inCents: number; outCents: number }> {
  const clauses = ['org_id = ?']
  const params: unknown[] = [orgId]
  if (range.from) {
    clauses.push('entry_date >= ?')
    params.push(range.from)
  }
  if (range.to) {
    clauses.push('entry_date <= ?')
    params.push(range.to)
  }

  const rows = await db.getAll<{ direction: string; total: number }>(
    `SELECT direction, SUM(amount_cents) as total
     FROM ledger_entries
     WHERE ${clauses.join(' AND ')}
     GROUP BY direction`,
    params,
  )

  let inCents = 0
  let outCents = 0
  for (const row of rows) {
    if (row.direction === 'in') inCents = Number(row.total) || 0
    if (row.direction === 'out') outCents = Number(row.total) || 0
  }
  return { inCents, outCents }
}

export type MonthlyLedgerPoint = {
  /** YYYY-MM */
  month: string
  inCents: number
  outCents: number
}

/** Last `months` calendar months (including current), oldest first. */
export async function sumLedgerByMonth(
  db: SanctuaryDb,
  orgId: string,
  months = 6,
): Promise<MonthlyLedgerPoint[]> {
  const now = new Date()
  const keys: string[] = []
  for (let i = months - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    keys.push(`${y}-${m}`)
  }

  const from = `${keys[0]}-01`
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0)
  const to = end.toISOString().slice(0, 10)

  const rows = await db.getAll<{
    month: string
    direction: string
    total: number
  }>(
    `SELECT substr(entry_date, 1, 7) as month, direction, SUM(amount_cents) as total
     FROM ledger_entries
     WHERE org_id = ? AND entry_date >= ? AND entry_date <= ?
     GROUP BY month, direction`,
    [orgId, from, to],
  )

  const map = new Map<string, { inCents: number; outCents: number }>()
  for (const key of keys) {
    map.set(key, { inCents: 0, outCents: 0 })
  }
  for (const row of rows) {
    const bucket = map.get(row.month)
    if (!bucket) continue
    const total = Number(row.total) || 0
    if (row.direction === 'in') bucket.inCents = total
    if (row.direction === 'out') bucket.outCents = total
  }

  return keys.map((month) => ({
    month,
    inCents: map.get(month)?.inCents ?? 0,
    outCents: map.get(month)?.outCents ?? 0,
  }))
}

export type ExpenseCategoryBreakdown = {
  categoryId: string
  label: string
  totalCents: number
}

export async function sumExpensesByCategory(
  db: SanctuaryDb,
  orgId: string,
  limit = 5,
): Promise<ExpenseCategoryBreakdown[]> {
  const rows = await db.getAll<{
    category_id: string
    label: string | null
    total: number
  }>(
    `SELECT e.category_id, c.label, SUM(e.amount_cents) as total
     FROM ledger_entries e
     JOIN ledger_categories c ON c.id = e.category_id
     WHERE e.org_id = ? AND e.direction = 'out'
     GROUP BY e.category_id, c.label
     ORDER BY total DESC
     LIMIT ?`,
    [orgId, limit],
  ).catch(() => [])

  return rows.map((r) => ({
    categoryId: r.category_id,
    label: r.label?.trim() || 'General',
    totalCents: Number(r.total) || 0,
  }))
}


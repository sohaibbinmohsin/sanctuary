import type { SanctuaryDb } from '@/shared/lib/db'
import type { DonorRecord } from '@/features/sync/powersync/schema'
import type { CurrencyCode } from '@/features/ledger/domain/ledger'

export type CreateDonorInput = {
  orgId: string
  displayName: string
  membershipTypeId?: string | null
  monthlyAmountCents?: number | null
  currency: CurrencyCode
}

export type UpdateDonorInput = {
  orgId: string
  displayName: string
  membershipTypeId?: string | null
  monthlyAmountCents?: number | null
  currency: CurrencyCode
}

export type DonorListRow = DonorRecord & {
  membership_type_label?: string | null
}

export type DonorDetailRow = DonorListRow

async function assertMembershipTypeInOrg(
  db: SanctuaryDb,
  orgId: string,
  membershipTypeId: string | null | undefined,
): Promise<string | null> {
  if (!membershipTypeId) return null
  const row = await db.getOptional<{ id: string; org_id: string }>(
    `SELECT id, org_id FROM membership_types WHERE id = ?`,
    [membershipTypeId],
  )
  if (!row || row.org_id !== orgId) {
    throw new Error('Membership type not found.')
  }
  return row.id
}

function normalizeAmount(
  cents: number | null | undefined,
  currency: CurrencyCode,
): { monthly_amount_cents: number | null; currency: CurrencyCode | null } {
  if (cents == null) {
    return { monthly_amount_cents: null, currency: null }
  }
  if (!Number.isInteger(cents) || cents <= 0) {
    throw new Error('Monthly amount must be greater than zero.')
  }
  return {
    monthly_amount_cents: cents,
    currency: currency === 'USD' ? 'USD' : 'PKR',
  }
}

export async function createDonor(
  db: SanctuaryDb,
  input: CreateDonorInput,
): Promise<DonorRecord> {
  const display_name = input.displayName.trim()
  if (!display_name) {
    throw new Error('Enter a donor name.')
  }
  const membership_type_id = await assertMembershipTypeInOrg(
    db,
    input.orgId,
    input.membershipTypeId,
  )
  const amount = normalizeAmount(input.monthlyAmountCents, input.currency)
  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  await db.execute(
    `INSERT INTO donors (
      id, org_id, display_name, membership_type_id, monthly_amount_cents, currency, archived, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    [
      id,
      input.orgId,
      display_name,
      membership_type_id,
      amount.monthly_amount_cents,
      amount.currency,
      now,
      now,
    ],
  )
  return {
    id,
    org_id: input.orgId,
    display_name,
    membership_type_id,
    monthly_amount_cents: amount.monthly_amount_cents,
    currency: amount.currency,
    archived: 0,
    created_at: now,
    updated_at: now,
  }
}

export async function listDonors(
  db: SanctuaryDb,
  orgId: string,
): Promise<DonorListRow[]> {
  return db.getAll<DonorListRow>(
    `SELECT d.*, t.label as membership_type_label
     FROM donors d
     LEFT JOIN membership_types t ON t.id = d.membership_type_id
     WHERE d.org_id = ? AND d.archived = 0
     ORDER BY d.display_name ASC`,
    [orgId],
  )
}

export async function getDonor(
  db: SanctuaryDb,
  id: string,
): Promise<DonorDetailRow | null> {
  return db.getOptional<DonorDetailRow>(
    `SELECT d.*, t.label as membership_type_label
     FROM donors d
     LEFT JOIN membership_types t ON t.id = d.membership_type_id
     WHERE d.id = ?`,
    [id],
  )
}

export async function updateDonor(
  db: SanctuaryDb,
  id: string,
  input: UpdateDonorInput,
): Promise<void> {
  const display_name = input.displayName.trim()
  if (!display_name) {
    throw new Error('Enter a donor name.')
  }
  const membership_type_id = await assertMembershipTypeInOrg(
    db,
    input.orgId,
    input.membershipTypeId,
  )
  const amount = normalizeAmount(input.monthlyAmountCents, input.currency)
  const now = new Date().toISOString()
  await db.execute(
    `UPDATE donors SET
      display_name = ?,
      membership_type_id = ?,
      monthly_amount_cents = ?,
      currency = ?,
      updated_at = ?
     WHERE id = ? AND org_id = ?`,
    [
      display_name,
      membership_type_id,
      amount.monthly_amount_cents,
      amount.currency,
      now,
      id,
      input.orgId,
    ],
  )
}

export async function archiveDonor(db: SanctuaryDb, id: string): Promise<void> {
  const now = new Date().toISOString()
  await db.execute(
    `UPDATE donors SET archived = 1, updated_at = ? WHERE id = ?`,
    [now, id],
  )
}

export async function searchDonors(
  db: SanctuaryDb,
  orgId: string,
  query: string,
): Promise<DonorRecord[]> {
  const q = query.trim()
  if (!q) return []
  const rows = await db.getAll<DonorRecord>(
    `SELECT * FROM donors
     WHERE org_id = ? AND archived = 0 AND LOWER(display_name) LIKE ?
     ORDER BY display_name ASC`,
    [orgId, `%${q.toLowerCase()}%`],
  )
  return rows.slice(0, 8)
}

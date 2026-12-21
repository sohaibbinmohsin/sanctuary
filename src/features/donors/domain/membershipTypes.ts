import type { SanctuaryDb } from '@/shared/lib/db'
import type { MembershipTypeRecord } from '@/features/sync/powersync/schema'

export async function listMembershipTypes(
  db: SanctuaryDb,
  orgId: string,
  includeArchived = false,
): Promise<MembershipTypeRecord[]> {
  if (includeArchived) {
    return db.getAll<MembershipTypeRecord>(
      `SELECT * FROM membership_types WHERE org_id = ? ORDER BY label ASC`,
      [orgId],
    )
  }
  return db.getAll<MembershipTypeRecord>(
    `SELECT * FROM membership_types WHERE org_id = ? AND archived = 0 ORDER BY label ASC`,
    [orgId],
  )
}

export async function createMembershipType(
  db: SanctuaryDb,
  input: { orgId: string; label: string },
): Promise<MembershipTypeRecord> {
  const label = input.label.trim()
  if (!label) {
    throw new Error('Enter a membership type.')
  }
  const existing = await listMembershipTypes(db, input.orgId, true)
  const duplicate = existing.some(
    (row) => (row.label ?? '').trim().toLowerCase() === label.toLowerCase(),
  )
  if (duplicate) {
    throw new Error('That type already exists.')
  }
  const id = crypto.randomUUID()
  const created_at = new Date().toISOString()
  await db.execute(
    `INSERT INTO membership_types (id, org_id, label, archived, created_at)
     VALUES (?, ?, ?, 0, ?)`,
    [id, input.orgId, label, created_at],
  )
  return {
    id,
    org_id: input.orgId,
    label,
    archived: 0,
    created_at,
  }
}

export async function renameMembershipType(
  db: SanctuaryDb,
  id: string,
  label: string,
): Promise<void> {
  await db.execute(`UPDATE membership_types SET label = ? WHERE id = ?`, [
    label.trim(),
    id,
  ])
}

export async function archiveMembershipType(
  db: SanctuaryDb,
  id: string,
): Promise<void> {
  await db.execute(`UPDATE membership_types SET archived = 1 WHERE id = ?`, [id])
}

export async function unarchiveMembershipType(
  db: SanctuaryDb,
  id: string,
): Promise<void> {
  await db.execute(`UPDATE membership_types SET archived = 0 WHERE id = ?`, [id])
}

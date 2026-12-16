import type { SanctuaryDb } from '@/shared/lib/db'
import type { CurrencyCode, LedgerDirection } from '@/features/ledger/domain/ledger'
import { setPartnerLogo } from '@/features/settings/domain/partnerLogo'
import { ALL_MODULE_IDS, formatEnabledModules, type AppModuleId } from '@/shared/domain/modules'
import { parseServiceCities, serializeServiceCities } from '@/shared/domain/serviceCities'

export type StatusDraft = {
  id?: string
  label: string
  countsAsInCare: boolean
}

export type CategoryDraft = {
  id?: string
  label: string
  direction: LedgerDirection
}

export const DEFAULT_ONBOARDING_STATUSES: readonly StatusDraft[] = [
  { label: 'Intake', countsAsInCare: true },
  { label: 'Quarantine', countsAsInCare: true },
  { label: 'Treatment', countsAsInCare: true },
  { label: 'Critical', countsAsInCare: true },
  { label: 'In sanctuary', countsAsInCare: true },
  { label: 'Adopted', countsAsInCare: false },
  { label: 'Transferred', countsAsInCare: false },
  { label: 'Released', countsAsInCare: false },
  { label: 'Deceased', countsAsInCare: false },
]

export const DEFAULT_ONBOARDING_CATEGORIES: readonly CategoryDraft[] = [
  { label: 'Donation', direction: 'in' },
  { label: 'Food & Nutrition', direction: 'out' },
  { label: 'Medical & Vet', direction: 'out' },
  { label: 'Supplies & Bedding', direction: 'out' },
  { label: 'Facility & Operations', direction: 'out' },
]

export type CommitOnboardingInput = {
  orgId: string
  userId?: string
  name: string
  initials: string
  currency?: CurrencyCode
  logoFile?: File | null
  acceptsReports?: boolean
  serviceCities?: string[]
  statuses: StatusDraft[]
  categories: CategoryDraft[]
}

export async function commitOnboarding(
  db: SanctuaryDb,
  input: CommitOnboardingInput,
): Promise<void> {
  const name = input.name.trim()
  if (!name) {
    throw new Error('Enter your shelter name.')
  }
  const initials = input.initials.trim() || name.slice(0, 3).toUpperCase()
  const currency: CurrencyCode = input.currency === 'USD' ? 'USD' : 'PKR'
  const acceptsReports = input.acceptsReports !== false
  const modules: AppModuleId[] = acceptsReports
    ? [...ALL_MODULE_IDS]
    : ALL_MODULE_IDS.filter((m) => m !== 'reports')
  const enabledModulesJson = formatEnabledModules(modules)
  const serviceCities = acceptsReports
    ? parseServiceCities(input.serviceCities ?? [])
    : []
  const serviceCitiesJson = serializeServiceCities(serviceCities)
  const filteredStatuses = input.statuses
    .map((s) => ({ ...s, label: s.label.trim() }))
    .filter((s) => Boolean(s.label))

  if (filteredStatuses.length === 0) {
    throw new Error('Add at least one animal status.')
  }

  const filteredCategories = input.categories
    .map((c) => ({ ...c, label: c.label.trim() }))
    .filter((c) => Boolean(c.label))

  if (filteredCategories.length === 0) {
    throw new Error('Add at least one ledger category.')
  }

  if (input.logoFile) {
    await setPartnerLogo(db, input.orgId, input.logoFile)
  }

  const now = new Date().toISOString()
  const existingMember = input.userId
    ? await db.getOptional<{ id: string }>(
        `SELECT id FROM org_members WHERE org_id = ? AND user_id = ? LIMIT 1`,
        [input.orgId, input.userId],
      )
    : null

  await db.writeTransaction(async (tx) => {
    await tx.execute(
      `UPDATE organizations SET name = ?, initials = ?, currency = ?, enabled_modules = ?, service_cities = ?, setup_completed = 1 WHERE id = ?`,
      [name, initials, currency, enabledModulesJson, serviceCitiesJson, input.orgId],
    )

    await tx.execute(
      `INSERT OR IGNORE INTO organizations (id, name, initials, logo_r2_key, public_enabled, public_slug, setup_completed, currency, enabled_modules, service_cities, created_at)` +
        ` VALUES (?, ?, ?, NULL, 0, NULL, 1, ?, ?, ?, ?)`,
      [input.orgId, name, initials, currency, enabledModulesJson, serviceCitiesJson, now],
    )

    if (input.userId && !existingMember) {
      await tx.execute(
        `INSERT OR IGNORE INTO org_members (id, org_id, user_id, role, created_at)
         VALUES (?, ?, ?, 'admin', ?)`,
        [crypto.randomUUID(), input.orgId, input.userId, now],
      )
    }

    await tx.execute(`DELETE FROM animal_statuses WHERE org_id = ?`, [input.orgId])
    for (let i = 0; i < filteredStatuses.length; i++) {
      const s = filteredStatuses[i]
      const statusId = s.id || crypto.randomUUID()
      await tx.execute(
        `INSERT INTO animal_statuses (id, org_id, label, sort_order, counts_as_in_care, archived, created_at)
         VALUES (?, ?, ?, ?, ?, 0, ?)`,
        [statusId, input.orgId, s.label, i + 1, s.countsAsInCare ? 1 : 0, now],
      )
    }

    await tx.execute(`DELETE FROM ledger_categories WHERE org_id = ?`, [input.orgId])
    for (const c of filteredCategories) {
      const catId = c.id || crypto.randomUUID()
      await tx.execute(
        `INSERT INTO ledger_categories (id, org_id, label, direction, archived, created_at)
         VALUES (?, ?, ?, ?, 0, ?)`,
        [catId, input.orgId, c.label, c.direction, now],
      )
    }
  })
}

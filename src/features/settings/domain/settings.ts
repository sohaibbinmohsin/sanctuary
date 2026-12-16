import type { SanctuaryDb } from '@/shared/lib/db'
import { formatEnabledModules, type AppModuleId } from '@/shared/domain/modules'
import { parseServiceCities, serializeServiceCities } from '@/shared/domain/serviceCities'
import { supabase } from '@/shared/lib/supabase'

export async function updateOrganizationModules(
  db: SanctuaryDb,
  orgId: string,
  modules: AppModuleId[],
): Promise<void> {
  const jsonValue = formatEnabledModules(modules)
  await db.execute(
    `UPDATE organizations SET enabled_modules = ? WHERE id = ?`,
    [jsonValue, orgId],
  )
}

export async function updateOrgServiceCities(
  db: SanctuaryDb,
  orgId: string,
  cities: string[],
): Promise<void> {
  const clean = parseServiceCities(cities)
  const serialized = serializeServiceCities(clean)
  await db.execute(
    `UPDATE organizations SET service_cities = ? WHERE id = ?`,
    [serialized, orgId],
  )
  await supabase
    .from('organizations')
    .update({ service_cities: clean })
    .eq('id', orgId)
    .then(() => undefined, () => undefined)
}

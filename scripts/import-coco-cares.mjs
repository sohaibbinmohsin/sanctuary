#!/usr/bin/env node
/**
 * Import the private Coco Cares workbook.
 *
 * Sheets: Expense Log, dog profiles (trailing space), sponsorships.
 * Logs are counts and the mode only. Names, notes, amounts from cells,
 * and membership labels are not printed.
 * --apply is the only path that opens a connection. It selects the
 * organization by --organization-id, not by name.
 *
 *   node --experimental-strip-types scripts/import-coco-cares.mjs --xlsx ./workbook.xlsx
 *   node --experimental-strip-types scripts/import-coco-cares.mjs --xlsx ./workbook.xlsx --apply --organization-id <uuid>
 */

import { randomUUID } from 'node:crypto'
import postgres from 'postgres'
import { loadEnvFiles } from './load-env.mjs'
import { nextShelterId } from '../src/shared/lib/ids/shelterId.ts'
import { pickCensusStatusId } from '../src/features/animals/domain/censusImport.ts'
import {
  CocoCaresPlanError,
  cocoCaresCounts,
  planCocoCaresImport,
} from '../src/features/animals/domain/cocoCaresImport.ts'

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

loadEnvFiles()

function getConnectionString() {
  const raw =
    process.env.DATABASE_PROD_URL ||
    process.env.SUPABASE_DB_URL ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL
  if (!raw) return null
  if (raw.includes('db.azfzhbxyxnfqvjehemus.supabase.co')) {
    const u = new URL(raw)
    return `postgres://${encodeURIComponent(u.username)}.azfzhbxyxnfqvjehemus:${encodeURIComponent(u.password)}@aws-0-ap-southeast-2.pooler.supabase.com:5432${u.pathname}`
  }
  return raw
}

function argValue(flag) {
  const index = process.argv.indexOf(flag)
  if (index === -1) return null
  return process.argv[index + 1] ?? null
}

function arrivalTreatedAt(intakeDate) {
  const localNoon = new Date(`${intakeDate}T12:00:00`)
  if (Number.isNaN(localNoon.getTime())) return new Date().toISOString()
  return localNoon.toISOString()
}

function organizationIdFromArgs() {
  const value = argValue('--organization-id')
  if (value == null) return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function printCounts(plan) {
  const counts = cocoCaresCounts(plan)
  console.log(`Dogs to import: ${counts.dogs}`)
  console.log(`Expense rows to import: ${counts.expenses}`)
  console.log(`Expense rows linked to a dog: ${counts.expensesLinked}`)
  console.log(`Expense rows unlinked: ${counts.expensesUnlinked}`)
  console.log(`Distinct outgoing categories on the sheet: ${counts.outgoingCategories}`)
  console.log(`Membership types to import: ${counts.membershipTypes}`)
  console.log(`Donors to import: ${counts.donors}`)
  console.log(`Received months to import: ${counts.receivedMonths}`)
  console.log(`Sponsorship gifts to import: ${counts.gifts}`)
  console.log(`Skipped sponsorship rows 99-145: ${counts.skipped.sponsorshipBroken}`)
  console.log(`Skipped pending vaccines: ${counts.skipped.pendingVaccines}`)
  console.log(`Skipped pending shots: ${counts.skipped.pendingShots}`)
  console.log(`Skipped pending deworming: ${counts.skipped.pendingDeworming}`)
  console.log(`Skipped per-dog medical expense lists: ${counts.skipped.medicalLists}`)
  console.log(`Skipped report-card Yes values: ${counts.skipped.reportCards}`)
  console.log(`Skipped Recurring?: ${counts.skipped.recurring}`)
}

function publicError(err) {
  if (err instanceof CocoCaresPlanError) return err.message
  const message = err instanceof Error ? err.message : ''
  if (
    message === 'Missing --xlsx' ||
    message === 'Missing --organization-id' ||
    message === '--organization-id must be a UUID' ||
    message === 'Workbook not found' ||
    message === 'No database connection string found in the environment or .env.local' ||
    message === 'Organization has no initials.' ||
    message === 'Organization has no animal status to assign.' ||
    message === 'Organization currency is not PKR.' ||
    message === 'Organization already has ledger rows.' ||
    /^Expected one organization match\. Found \d+\.$/.test(message) ||
    /^Dog names already in organization: \d+$/.test(message) ||
    /^Donor names already in organization: \d+$/.test(message)
  ) {
    return message
  }
  const code =
    err && typeof err === 'object' && typeof err.code === 'string' && /^[0-9A-Z]{5}$/.test(err.code)
      ? ` (${err.code})`
      : ''
  return `Import failed${code}`
}

async function main() {
  const xlsxPath = argValue('--xlsx')
  if (!xlsxPath) {
    console.error('Missing --xlsx')
    process.exit(1)
  }
  const apply = process.argv.includes('--apply')
  let plan
  try {
    plan = await planCocoCaresImport(xlsxPath)
  } catch (err) {
    if (err instanceof CocoCaresPlanError) {
      console.error(err.message)
      process.exit(1)
    }
    console.error('Workbook not found')
    process.exit(1)
  }

  console.log(apply ? 'Mode: apply' : 'Mode: dry-run')
  printCounts(plan)
  if (!apply) return

  const organizationId = organizationIdFromArgs()
  if (!organizationId) {
    console.error('Missing --organization-id')
    process.exit(1)
  }
  if (!UUID_RE.test(organizationId)) {
    console.error('--organization-id must be a UUID')
    process.exit(1)
  }

  const connectionString = getConnectionString()
  if (!connectionString) {
    console.error('No database connection string found in the environment or .env.local')
    process.exit(1)
  }
  const sql = postgres(connectionString, {
    max: 1,
    ssl: connectionString.includes('supabase') ? 'require' : false,
  })
  try {
    const orgs = await sql`
      select id, initials, currency
      from organizations
      where id = ${organizationId}::uuid
    `
    if (orgs.length !== 1) {
      console.error(`Expected one organization match. Found ${orgs.length}.`)
      process.exit(1)
    }
    const org = orgs[0]
    if (!org.initials || !String(org.initials).trim()) {
      console.error('Organization has no initials.')
      process.exit(1)
    }
    if (String(org.currency ?? '').toUpperCase() !== 'PKR') {
      console.error('Organization currency is not PKR.')
      process.exit(1)
    }
    const statuses = await sql`
      select id, label, counts_as_in_care, archived
      from animal_statuses
      where org_id = ${org.id}
    `
    const statusId = pickCensusStatusId(statuses)
    if (!statusId) {
      console.error('Organization has no animal status to assign.')
      process.exit(1)
    }

    const now = new Date().toISOString()
    await sql.begin(async (tx) => {
      const existingAnimals = await tx`
        select 1 as present
        from animals
        where org_id = ${org.id}
          and archived = false
          and lower(btrim(name)) in ${tx(plan.dogs.map((dog) => dog.name.trim().toLowerCase()))}
      `
      if (existingAnimals.length > 0) {
        throw new Error(`Dog names already in organization: ${existingAnimals.length}`)
      }
      const existingDonors = await tx`
        select 1 as present
        from donors
        where org_id = ${org.id}
          and lower(btrim(display_name)) in ${tx(plan.donors.map((donor) => donor.displayName.trim().toLowerCase()))}
      `
      if (existingDonors.length > 0) {
        throw new Error(`Donor names already in organization: ${existingDonors.length}`)
      }
      const existingLedger = await tx`
        select 1 as present
        from ledger_entries
        where org_id = ${org.id}
        limit 1
      `
      if (existingLedger.length > 0) {
        throw new Error('Organization already has ledger rows.')
      }

      const codeRows = await tx`
        select shelter_code from animals where org_id = ${org.id}
      `
      const codes = codeRows.map((row) => row.shelter_code)
      const animalIds = new Map()
      for (const dog of plan.dogs) {
        const shelterCode = nextShelterId(String(org.initials).trim(), codes)
        codes.push(shelterCode)
        const animalId = randomUUID()
        animalIds.set(dog.name.trim().toLowerCase(), animalId)
        for (const key of dog.matchKeys) animalIds.set(key, animalId)
        await tx`
          insert into animals (
            id, org_id, shelter_code, name, species, sex, markings,
            intake_date, status_id, notes, archived, created_at, updated_at,
            life_stage, sterilized, age_years, age_months
          ) values (
            ${animalId}, ${org.id}, ${shelterCode}, ${dog.name}, ${dog.species},
            ${dog.sex}, ${dog.markings}, ${dog.intakeDate}, ${statusId}, ${dog.notes},
            ${false}, ${now}, ${now}, ${dog.lifeStage}, ${dog.sterilized},
            ${dog.ageYears}, ${dog.ageMonths}
          )
        `
        await tx`
          insert into treatments (
            id, org_id, animal_id, treated_at, treatment_type, notes,
            ledger_entry_id, hide_from_public, created_at, vaccine
          ) values (
            ${randomUUID()}, ${org.id}, ${animalId},
            ${arrivalTreatedAt(dog.intakeDate)}, 'arrived', ${null},
            ${null}, ${false}, ${now}, ${null}
          )
        `
      }

      const categoryRows = await tx`
        select id, label, direction
        from ledger_categories
        where org_id = ${org.id}
          and archived = false
      `
      const categoryIds = new Map()
      for (const row of categoryRows) {
        categoryIds.set(`${row.direction}:${String(row.label).trim().toLowerCase()}`, row.id)
      }
      async function ensureCategory(label, direction) {
        const key = `${direction}:${label.trim().toLowerCase()}`
        const existing = categoryIds.get(key)
        if (existing) return existing
        const id = randomUUID()
        await tx`
          insert into ledger_categories (id, org_id, label, direction, archived, created_at)
          values (${id}, ${org.id}, ${label}, ${direction}, ${false}, ${now})
        `
        categoryIds.set(key, id)
        return id
      }

      for (const expense of plan.expenses) {
        const categoryId = await ensureCategory(expense.categoryLabel, 'out')
        const animalId = expense.animalMatchKey
          ? animalIds.get(expense.animalMatchKey) ?? null
          : null
        await tx`
          insert into ledger_entries (
            id, org_id, category_id, direction, amount_cents, currency, entry_date,
            notes, animal_id, donor_id, is_anonymous, hide_from_public, created_at
          ) values (
            ${randomUUID()}, ${org.id}, ${categoryId}, 'out', ${expense.amountCents},
            'PKR', ${expense.entryDate}, ${expense.notes}, ${animalId}, ${null},
            ${false}, ${true}, ${now}
          )
        `
      }

      const typeIds = new Map()
      const existingTypes = await tx`
        select id, label
        from membership_types
        where org_id = ${org.id}
          and archived = false
      `
      for (const row of existingTypes) {
        typeIds.set(String(row.label).trim().toLowerCase(), row.id)
      }
      for (const label of plan.membershipTypes) {
        const key = label.trim().toLowerCase()
        if (typeIds.has(key)) continue
        const id = randomUUID()
        await tx`
          insert into membership_types (id, org_id, label, archived, created_at)
          values (${id}, ${org.id}, ${label}, ${false}, ${now})
        `
        typeIds.set(key, id)
      }

      const donorIds = new Map()
      for (const donor of plan.donors) {
        const id = randomUUID()
        donorIds.set(donor.displayName, id)
        await tx`
          insert into donors (
            id, org_id, display_name, membership_type_id, monthly_amount_cents,
            currency, archived, created_at, updated_at
          ) values (
            ${id}, ${org.id}, ${donor.displayName},
            ${typeIds.get(donor.membershipType.trim().toLowerCase())},
            ${donor.monthlyAmountCents}, 'PKR', ${false}, ${now}, ${now}
          )
        `
      }
      for (const month of plan.receivedMonths) {
        await tx`
          insert into donor_received_months (id, org_id, donor_id, month, created_at)
          values (
            ${randomUUID()}, ${org.id}, ${donorIds.get(month.displayName)},
            ${month.month}, ${now}
          )
        `
      }
      const incomeCategoryId = await ensureCategory(plan.incomeCategoryLabel, 'in')
      for (const gift of plan.gifts) {
        await tx`
          insert into ledger_entries (
            id, org_id, category_id, direction, amount_cents, currency, entry_date,
            notes, animal_id, donor_id, is_anonymous, hide_from_public, created_at
          ) values (
            ${randomUUID()}, ${org.id}, ${incomeCategoryId}, 'in', ${gift.amountCents},
            'PKR', ${gift.entryDate}, ${null}, ${null}, ${donorIds.get(gift.displayName)},
            ${true}, ${false}, ${now}
          )
        `
      }
    })
    console.log(`Imported dogs: ${plan.dogs.length}`)
    console.log(`Imported expenses: ${plan.expenses.length}`)
    console.log(`Imported donors: ${plan.donors.length}`)
    console.log(`Imported gifts: ${plan.gifts.length}`)
  } finally {
    await sql.end()
  }
}

main().catch((err) => {
  console.error(publicError(err))
  process.exit(1)
})

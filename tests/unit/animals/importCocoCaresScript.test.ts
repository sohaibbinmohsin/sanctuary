import { spawnSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'

const privateImportOutput =
  /Alpha|Member A|Member B|Clinic One|Settled in kennel|Alpha kibble|Yard repair|Staff meal|Fairy Dog|Lima|https:\/\/|postgres:\/\/|postgresql:\/\/|127\.0\.0\.1/

const deadDatabaseEnv: NodeJS.ProcessEnv = {
  ...process.env,
  DATABASE_PROD_URL: 'postgres://coco-secret:secret-pass@127.0.0.1:1/postgres',
  SUPABASE_DB_URL: 'postgres://coco-secret:secret-pass@127.0.0.1:1/postgres',
  DATABASE_URL: 'postgres://coco-secret:secret-pass@127.0.0.1:1/postgres',
  POSTGRES_URL: 'postgres://coco-secret:secret-pass@127.0.0.1:1/postgres',
}

async function writeSample(): Promise<string> {
  const workbook = new ExcelJS.Workbook()
  const expenses = workbook.addWorksheet('Expense Log')
  expenses.getCell('A4').value = 'Month'
  expenses.getCell('B4').value = 'Category'
  expenses.getCell('C4').value = 'Expense description'
  expenses.getCell('D4').value = 'Dog / Purpose'
  expenses.getCell('E4').value = 'Amount (PKR)'
  expenses.getCell('F4').value = 'Recurring?'
  expenses.getCell('A5').value = new Date(Date.UTC(2026, 9, 1))
  expenses.getCell('B5').value = 'Food'
  expenses.getCell('C5').value = 'Alpha kibble'
  expenses.getCell('D5').value = 'Alpha'
  expenses.getCell('E5').value = 'PKR 1000'

  const dogs = workbook.addWorksheet('dog profiles ')
  const names = [
    'Alpha',
    'Bravo',
    'Charlie',
    'Delta',
    'Echo',
    'Foxtrot',
    'Golf',
    'Hotel',
    'India',
    'Juliet',
    'Kilo',
    'Lima',
  ]
  let row = 1
  for (const name of names) {
    dogs.getCell(`A${row}`).value = 'COCO CARES | DOG PROFILE'
    dogs.getCell(`A${row + 1}`).value = name
    dogs.getCell(`A${row + 5}`).value = 'Name'
    dogs.getCell(`B${row + 5}`).value = name
    dogs.getCell(`A${row + 6}`).value = 'Intake Date'
    dogs.getCell(`B${row + 6}`).value = '23.09.2026'
    dogs.getCell(`A${row + 7}`).value = 'Estimated Age'
    dogs.getCell(`B${row + 7}`).value = '1 year'
    dogs.getCell(`A${row + 8}`).value = 'Sex'
    dogs.getCell(`B${row + 8}`).value = 'Male'
    dogs.getCell(`A${row + 9}`).value = 'Colour/Markings'
    dogs.getCell(`B${row + 9}`).value = 'Brown'
    dogs.getCell(`A${row + 20}`).value = 'Neutered'
    dogs.getCell(`B${row + 20}`).value = 'No'
    row += 24
  }

  const sponsors = workbook.addWorksheet('sponsorships')
  sponsors.getCell('A7').value = 'Monthly Members'
  sponsors.getCell('B7').value = 'Membership Type'
  sponsors.getCell('C7').value = 'Amount'
  sponsors.getCell('D7').value = 'Recieved for October'
  sponsors.getCell('E7').value = 'Report Card October'
  sponsors.getCell('F7').value = 'Received for November'
  sponsors.getCell('G7').value = 'Report Card November'
  sponsors.getCell('H7').value = 'Recieved for December'
  sponsors.getCell('I7').value = 'Recieved for January'
  sponsors.getCell('J7').value = 'Recieved for February'
  sponsors.getCell('K7').value = 'Recieved for March'
  sponsors.getCell('A8').value = 'Member A'
  sponsors.getCell('B8').value = 'Head Chef'
  sponsors.getCell('C8').value = 3000
  sponsors.getCell('D8').value = 'Yes'

  const file = path.join(mkdtempSync(path.join(tmpdir(), 'coco-script-')), 'sample.xlsx')
  await workbook.xlsx.writeFile(file)
  return file
}

function runImport(args: string[], env: NodeJS.ProcessEnv = deadDatabaseEnv) {
  return spawnSync(
    process.execPath,
    ['--experimental-strip-types', 'scripts/import-coco-cares.mjs', ...args],
    { encoding: 'utf8', env, timeout: 15000 },
  )
}

describe('import-coco-cares script', () => {
  it('dry-runs counts only and does not open a database', async () => {
    const file = await writeSample()
    const result = runImport(['--xlsx', file])
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('Mode: dry-run')
    expect(result.stdout).toContain('Dogs to import: 12')
    expect(result.stdout).toContain('Expense rows to import: 1')
    expect(result.stdout).toContain('Donors to import: 1')
    expect(result.stdout).toContain('Sponsorship gifts to import: 1')
    const combined = `${result.stdout}\n${result.stderr}`
    expect(combined).not.toMatch(privateImportOutput)
  })

  it('exits with an error when --xlsx is missing', () => {
    const result = runImport([])
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('Missing --xlsx')
  })

  it('refuses apply without an organization id before opening a connection', async () => {
    const file = await writeSample()
    const result = runImport(['--xlsx', file, '--apply'])
    expect(result.status).toBe(1)
    expect(result.stderr.trim()).toBe('Missing --organization-id')
    expect(`${result.stdout}\n${result.stderr}`).not.toMatch(privateImportOutput)
  })
})

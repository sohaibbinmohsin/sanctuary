import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import {
  foldMembershipLabel,
  parseCocoCaresAge,
  parsePkrAmount,
  planCocoCaresImport,
} from '@/features/animals/domain/cocoCaresImport'

const DOG_NAMES = [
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
  'Lima Longname',
]

async function writeWorkbook(
  mutate?: (workbook: ExcelJS.Workbook) => void,
): Promise<string> {
  const workbook = new ExcelJS.Workbook()
  const expenses = workbook.addWorksheet('Expense Log')
  expenses.getCell('A1').value = 'Monthly'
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
  expenses.getCell('E5').value = 'PKR 25,700'
  expenses.getCell('F5').value = 'Monthly'
  expenses.getCell('A6').value = new Date(Date.UTC(2026, 10, 1))
  expenses.getCell('B6').value = 'Shelter facilities'
  expenses.getCell('C6').value = 'Yard repair'
  expenses.getCell('D6').value = 'Shelter'
  expenses.getCell('E6').value = 'pkr 2500'
  expenses.getCell('A7').value = new Date(Date.UTC(2026, 11, 1))
  expenses.getCell('B7').value = 'Shelter Facilities'
  expenses.getCell('C7').value = 'Staff meal'
  expenses.getCell('D7').value = 'Staff'
  expenses.getCell('E7').value = 'PKR 45550'
  expenses.getCell('A8').value = new Date(Date.UTC(2026, 9, 1))
  expenses.getCell('B8').value = 'Handling equipment'
  expenses.getCell('C8').value = 'Lead for Lima'
  expenses.getCell('D8').value = 'Lima'
  expenses.getCell('E8').value = 'PKR 1000'
  expenses.getCell('A9').value = new Date(Date.UTC(2026, 9, 1))
  expenses.getCell('B9').value = 'Wages'
  expenses.getCell('C9').value = 'Handler pay'
  expenses.getCell('D9').value = 'Staff'
  expenses.getCell('E9').value = 'PKR 2000'

  const dogs = workbook.addWorksheet('dog profiles ')
  let row = 1
  DOG_NAMES.forEach((name, index) => {
    const header = index === 11 ? 'Lima' : name.toUpperCase()
    dogs.getCell(`A${row}`).value = 'COCO CARES | DOG PROFILE'
    dogs.getCell(`A${row + 1}`).value = header
    dogs.getCell(`A${row + 3}`).value = '1. BASIC INFORMATION'
    dogs.getCell(`A${row + 4}`).value = 'Field'
    dogs.getCell(`B${row + 4}`).value = 'Details'
    dogs.getCell(`A${row + 5}`).value = 'Name'
    dogs.getCell(`B${row + 5}`).value = name
    dogs.getCell(`A${row + 6}`).value = 'Intake Date'
    dogs.getCell(`B${row + 6}`).value = '23.09.2026'
    dogs.getCell(`A${row + 7}`).value = 'Estimated Age'
    dogs.getCell(`B${row + 7}`).value =
      index === 0 ? '1.5 years' : index === 1 ? '1.5 months' : '1 year'
    dogs.getCell(`A${row + 8}`).value = 'Sex'
    dogs.getCell(`B${row + 8}`).value = index % 2 === 0 ? 'Male' : 'Female'
    dogs.getCell(`A${row + 9}`).value = 'Colour/Markings'
    dogs.getCell(`B${row + 9}`).value = 'Brown'
    dogs.getCell(`A${row + 10}`).value = 'Coat Condition'
    dogs.getCell(`B${row + 10}`).value = 'Normal'
    dogs.getCell(`A${row + 11}`).value = 'Eyes'
    dogs.getCell(`B${row + 11}`).value = 'Normal'
    dogs.getCell(`A${row + 12}`).value = 'Ears'
    dogs.getCell(`B${row + 12}`).value = 'Normal'
    dogs.getCell(`A${row + 13}`).value = 'Teeth/Mouth'
    dogs.getCell(`B${row + 13}`).value = 'Normal'
    dogs.getCell(`A${row + 15}`).value = '2. MEDICAL INFORMATION'
    dogs.getCell(`A${row + 16}`).value = 'Field'
    dogs.getCell(`B${row + 16}`).value = 'Details'
    dogs.getCell(`A${row + 17}`).value = 'Veterinary Clinic'
    dogs.getCell(`B${row + 17}`).value = 'Clinic One'
    dogs.getCell(`A${row + 18}`).value = '1st Vaccine Dose'
    dogs.getCell(`B${row + 18}`).value = '01.10.2026'
    dogs.getCell(`A${row + 19}`).value = '2nd Vaccine Dose'
    dogs.getCell(`B${row + 19}`).value = '01.11.2026 (pending)'
    dogs.getCell(`A${row + 20}`).value = index === 2 ? 'Spayed' : 'Neutered'
    dogs.getCell(`B${row + 20}`).value = index === 0 ? 'Yes – 28.10.2026' : 'No'
    dogs.getCell(`A${row + 21}`).value = 'Blood Panel'
    dogs.getCell(`B${row + 21}`).value = 'No'
    dogs.getCell(`A${row + 22}`).value = 'Medication Required'
    dogs.getCell(`B${row + 22}`).value = 'No'
    dogs.getCell(`A${row + 24}`).value = '3. MEDICAL EXPENSES'
    dogs.getCell(`A${row + 25}`).value = 'Expense'
    dogs.getCell(`B${row + 25}`).value = 'Amount (PKR)'
    dogs.getCell(`A${row + 26}`).value = 'Medical Expense'
    dogs.getCell(`B${row + 26}`).value = '500'
    dogs.getCell(`A${row + 28}`).value = '4. BEHAVIOUR & DAILY OBSERVATIONS'
    dogs.getCell(`A${row + 29}`).value = 'Date'
    dogs.getCell(`B${row + 29}`).value = 'Observation'
    dogs.getCell(`A${row + 30}`).value = 'General'
    dogs.getCell(`B${row + 30}`).value = 'Settled in kennel'
    row += 33
  })

  const sponsors = workbook.addWorksheet('sponsorships')
  sponsors.getCell('A1').value = 'full dog sponsor (fairy dog parent)'
  sponsors.getCell('B1').value = 15000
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
  sponsors.getCell('B8').value = 'Fairy Dog parent'
  sponsors.getCell('C8').value = 15000
  sponsors.getCell('D8').value = 'Yes'
  sponsors.getCell('E8').value = 'Yes'
  sponsors.getCell('F8').value = 'yes'
  sponsors.getCell('A9').value = 'Member B and Member C'
  sponsors.getCell('B9').value = 'Life Saver & Head Chef'
  sponsors.getCell('C9').value = 10000
  sponsors.getCell('H9').value = 'Yes'
  sponsors.getCell('I9').value = 'N/A'
  sponsors.getCell('A10').value = 'Member D'
  sponsors.getCell('B10').value = '2 Fairy Dog Parent'
  sponsors.getCell('C10').value = 30000
  sponsors.getCell('D10').value = 'Yes'
  sponsors.getCell('A99').value = 'Broken row'
  sponsors.getCell('B99').value = '$10 CAD'

  mutate?.(workbook)
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'coco-')), 'sample.xlsx')
  await workbook.xlsx.writeFile(file)
  return file
}

describe('parseCocoCaresAge', () => {
  it('maps decimal ages onto integer years and months', () => {
    expect(parseCocoCaresAge('1.5 years')).toEqual({ years: 1, months: 6 })
    expect(parseCocoCaresAge('1.5 months')).toEqual({ years: 0, months: 2 })
    expect(parseCocoCaresAge('1 year')).toEqual({ years: 1, months: 0 })
    expect(parseCocoCaresAge('11 months')).toEqual({ years: 0, months: 11 })
  })
})

describe('parsePkrAmount', () => {
  it('reads rupee text and plain integers as cents', () => {
    expect(parsePkrAmount('PKR 25,700')).toBe(2_570_000)
    expect(parsePkrAmount('PKR 45550')).toBe(4_555_000)
    expect(parsePkrAmount('pkr 2500')).toBe(250_000)
    expect(parsePkrAmount(15000)).toBe(1_500_000)
  })
})

describe('foldMembershipLabel', () => {
  it('folds case, spelling, and ampersand variants onto one label', () => {
    expect(foldMembershipLabel('Fairy Dog parent')).toBe('Fairy Dog Parent')
    expect(foldMembershipLabel('Life Saver & Head Chef')).toBe(
      'Life Saver and Head Chef',
    )
    expect(foldMembershipLabel('Life Saver and Head Chef')).toBe(
      'Life Saver and Head Chef',
    )
    expect(foldMembershipLabel('2 Fairy Dog Parent')).toBe('2 Fairy Dog Parent')
  })
})

describe('planCocoCaresImport', () => {
  it('plans dogs, expenses, donors, received months, and one gift per Yes', async () => {
    const plan = await planCocoCaresImport(await writeWorkbook())
    expect(plan.dogs).toHaveLength(12)
    expect(plan.dogs.every((dog) => dog.lifeStage === 'adult')).toBe(true)
    expect(plan.dogs[0]).toMatchObject({
      name: 'Alpha',
      species: 'Dog',
      sex: 'Male',
      ageYears: 1,
      ageMonths: 6,
      sterilized: 'yes',
      intakeDate: '2026-09-23',
    })
    expect(plan.dogs[1]?.ageYears).toBe(0)
    expect(plan.dogs[1]?.ageMonths).toBe(2)
    expect(plan.dogs[0]?.notes).toContain('Settled in kennel')
    expect(plan.dogs[0]?.notes).not.toContain('pending')
    expect(plan.dogs[11]?.matchKeys).toEqual(
      expect.arrayContaining(['lima longname', 'lima']),
    )

    expect(plan.expenses).toHaveLength(5)
    expect(plan.expenses.filter((row) => row.animalMatchKey)).toHaveLength(2)
    expect(plan.expenses.every((row) => row.hideFromPublic)).toBe(true)
    expect(plan.expenses[0]).toMatchObject({
      amountCents: 2_570_000,
      entryDate: '2026-10-01',
      categoryLabel: 'Food',
      animalMatchKey: 'alpha',
    })
    expect(plan.outgoingCategoryLabels).toEqual(
      expect.arrayContaining(['Food', 'Shelter Facilities', 'Handling Equipment', 'Wages']),
    )
    expect(plan.outgoingCategoryLabels).toHaveLength(4)

    expect(plan.membershipTypes).toEqual([
      'Fairy Dog Parent',
      'Life Saver and Head Chef',
      '2 Fairy Dog Parent',
    ])
    expect(plan.donors).toHaveLength(3)
    expect(plan.donors[1]?.displayName).toBe('Member B and Member C')
    expect(plan.receivedMonths).toHaveLength(4)
    expect(plan.gifts).toHaveLength(4)
    expect(plan.gifts.every((gift) => gift.notes === '')).toBe(true)
    expect(plan.gifts.every((gift) => gift.isAnonymous)).toBe(true)
    expect(plan.gifts.every((gift) => gift.hideFromPublic === false)).toBe(true)
    expect(plan.gifts.map((gift) => gift.entryDate).sort()).toEqual([
      '2026-10-01',
      '2026-10-01',
      '2026-11-01',
      '2026-12-01',
    ])
    expect(plan.incomeCategoryLabel).toBe('Sponsorship')
    expect(plan.skipped.sponsorshipBroken).toBe(1)
    expect(plan.skipped.reportCards).toBe(1)
    expect(plan.skipped.recurring).toBe(1)
    expect(plan.skipped.pendingVaccines).toBe(12)
    expect(plan.skipped.medicalLists).toBe(12)
  })

  it('refuses a missing dog sheet, including the trailing space', async () => {
    const file = await writeWorkbook((workbook) => {
      workbook.removeWorksheet('dog profiles ')
      workbook.addWorksheet('dog profiles')
    })
    await expect(planCocoCaresImport(file)).rejects.toThrow(/sheet/i)
  })
})

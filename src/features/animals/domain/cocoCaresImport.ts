import ExcelJS from 'exceljs'
import { parseCensusAge } from './censusImport.ts'
import type { Sterilized } from './sterilized.ts'

export const COCO_EXPENSE_HEADERS = [
  'Month',
  'Category',
  'Expense description',
  'Dog / Purpose',
  'Amount (PKR)',
  'Recurring?',
] as const

export const COCO_SPONSOR_HEADERS = [
  'Monthly Members',
  'Membership Type',
  'Amount',
  'Received for October',
  'Report Card October',
  'Received for November',
  'Report Card November',
  'Received for December',
  'Received for January',
  'Received for February',
  'Received for March',
] as const

const RECEIVED_MONTHS: { header: string; month: string; date: string }[] = [
  { header: 'Received for October', month: '2026-10', date: '2026-10-01' },
  { header: 'Received for November', month: '2026-11', date: '2026-11-01' },
  { header: 'Received for December', month: '2026-12', date: '2026-12-01' },
  { header: 'Received for January', month: '2027-01', date: '2027-01-01' },
  { header: 'Received for February', month: '2027-02', date: '2027-02-01' },
  { header: 'Received for March', month: '2027-03', date: '2027-03-01' },
]

const REPORT_CARD_HEADERS = ['Report Card October', 'Report Card November']

const NOTE_FIELDS = [
  'Coat Condition',
  'Eyes',
  'Ears',
  'Teeth/Mouth',
  'Bath Day',
  'Veterinary Clinic',
  'Blood Panel',
  'Medication Required',
] as const

export type CocoCaresDogPlan = {
  name: string
  matchKeys: string[]
  species: 'Dog'
  sex: 'Male' | 'Female'
  markings: string
  intakeDate: string
  sterilized: Sterilized
  ageYears: number
  ageMonths: number
  lifeStage: 'adult'
  notes: string
}

export type CocoCaresExpensePlan = {
  amountCents: number
  entryDate: string
  notes: string
  categoryLabel: string
  animalMatchKey: string | null
  hideFromPublic: true
  isAnonymous: false
}

export type CocoCaresDonorPlan = {
  displayName: string
  membershipType: string
  monthlyAmountCents: number
}

export type CocoCaresReceivedMonthPlan = {
  displayName: string
  month: string
}

export type CocoCaresGiftPlan = {
  displayName: string
  amountCents: number
  entryDate: string
  notes: ''
  isAnonymous: true
  hideFromPublic: false
}

export type CocoCaresSkipCounts = {
  sponsorshipBroken: number
  pendingVaccines: number
  pendingShots: number
  pendingDeworming: number
  medicalLists: number
  reportCards: number
  recurring: number
  notReceived: number
}

export type CocoCaresImportPlan = {
  dogs: CocoCaresDogPlan[]
  expenses: CocoCaresExpensePlan[]
  outgoingCategoryLabels: string[]
  membershipTypes: string[]
  donors: CocoCaresDonorPlan[]
  receivedMonths: CocoCaresReceivedMonthPlan[]
  gifts: CocoCaresGiftPlan[]
  incomeCategoryLabel: 'Sponsorship'
  skipped: CocoCaresSkipCounts
}

export class CocoCaresPlanError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CocoCaresPlanError'
  }
}

function fail(message: string): never {
  throw new CocoCaresPlanError(message)
}

export function normalizeHeader(value: string): string {
  return value.trim().replace(/recieved/gi, 'Received')
}

export function foldMembershipLabel(raw: string): string {
  const collapsed = raw.trim().replace(/&/g, ' and ').replace(/\s+/g, ' ')
  if (!collapsed) fail('Membership type is missing')
  return collapsed
    .split(' ')
    .map((word, index) => {
      if (index > 0 && word.toLowerCase() === 'and') return 'and'
      if (/^\d+$/.test(word)) return word
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    })
    .join(' ')
}

export function foldExpenseCategory(raw: string): string {
  const collapsed = raw.trim().replace(/\s+/g, ' ')
  if (!collapsed) fail('Expense category is missing')
  return collapsed
    .split(' ')
    .map((word) => {
      if (word === '&') return word
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    })
    .join(' ')
}

export function parseCocoCaresAge(
  raw: string,
): { years: number; months: number } | null {
  const text = raw.trim().toLowerCase().replace(/\s+/g, ' ')
  const halfYears = text.match(/^(\d+)\.5\s*years?$/)
  if (halfYears) {
    return { years: Number(halfYears[1]), months: 6 }
  }
  const halfMonths = text.match(/^(\d+)\.5\s*months?$/)
  if (halfMonths) {
    const months = Number(halfMonths[1]) + 1
    if (months > 11) return { years: 1, months: months - 12 }
    return { years: 0, months }
  }
  return parseCensusAge(raw)
}

export function parsePkrAmount(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.round(raw * 100)
  }
  const text = cellText(raw)
  if (!text) return null
  const digits = text.toLowerCase().replace(/pkr/g, '').replace(/,/g, '').trim()
  if (!/^\d+$/.test(digits)) return null
  const rupees = Number(digits)
  if (!Number.isInteger(rupees) || rupees <= 0) return null
  return rupees * 100
}

export function parseDmyDate(raw: unknown): string | null {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return utcDate(raw)
  }
  const text = cellText(raw)
  const match = text.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/)
  if (!match) return null
  const day = Number(match[1])
  const month = Number(match[2])
  const year = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function utcDate(value: Date): string {
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-${String(value.getUTCDate()).padStart(2, '0')}`
}

function firstOfMonth(raw: unknown): string | null {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return `${raw.getUTCFullYear()}-${String(raw.getUTCMonth() + 1).padStart(2, '0')}-01`
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const excelEpoch = Date.UTC(1899, 11, 30)
    const date = new Date(excelEpoch + raw * 86400000)
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-01`
  }
  const dmy = parseDmyDate(raw)
  if (dmy) return `${dmy.slice(0, 8)}01`
  const text = cellText(raw)
  const iso = text.match(/^(\d{4})-(\d{2})/)
  if (iso) return `${iso[1]}-${iso[2]}-01`
  return null
}

function cellText(raw: unknown): string {
  if (raw == null) return ''
  if (typeof raw === 'string') return raw.trim()
  if (typeof raw === 'number' && Number.isFinite(raw)) return String(raw)
  if (raw instanceof Date) return utcDate(raw)
  if (typeof raw === 'object' && raw && 'text' in raw) {
    return String((raw as { text: unknown }).text ?? '').trim()
  }
  if (typeof raw === 'object' && raw && 'result' in raw) {
    return cellText((raw as { result: unknown }).result)
  }
  if (typeof raw === 'object' && raw && 'richText' in raw) {
    const parts = (raw as { richText: { text?: string }[] }).richText
    return parts.map((part) => part.text ?? '').join('').trim()
  }
  return String(raw).trim()
}

function cellValue(cell: ExcelJS.Cell): unknown {
  const value = cell.value
  if (value && typeof value === 'object' && 'result' in value) {
    return (value as { result: unknown }).result
  }
  return value
}

function sheetByName(
  workbook: ExcelJS.Workbook,
  name: string,
): ExcelJS.Worksheet {
  const sheet = workbook.worksheets.find((item) => item.name === name)
  if (!sheet) fail('A required sheet is missing')
  return sheet
}

function rowText(sheet: ExcelJS.Worksheet, row: number, col: number): string {
  return cellText(cellValue(sheet.getRow(row).getCell(col)))
}

function rowRaw(sheet: ExcelJS.Worksheet, row: number, col: number): unknown {
  return cellValue(sheet.getRow(row).getCell(col))
}

function headersMatch(actual: string[], expected: readonly string[]): boolean {
  return expected.every(
    (header, index) => normalizeHeader(actual[index] ?? '') === header,
  )
}

function leadingYesNo(raw: string): Sterilized | null {
  const text = raw.trim().toLowerCase()
  if (text.startsWith('yes')) return 'yes'
  if (text.startsWith('no')) return 'no'
  return null
}

function isPending(value: string): boolean {
  return /\bpending\b/i.test(value)
}

function isVaccineLabel(label: string): boolean {
  return /vaccine|dose/i.test(label)
}

function isShotLabel(label: string): boolean {
  return /shot/i.test(label)
}

function maxRow(sheet: ExcelJS.Worksheet): number {
  return Math.max(sheet.rowCount, sheet.actualRowCount ?? 0, 1)
}

function parseDogs(sheet: ExcelJS.Worksheet, skipped: CocoCaresSkipCounts) {
  const starts: number[] = []
  for (let row = 1; row <= maxRow(sheet); row += 1) {
    if (rowText(sheet, row, 1) === 'COCO CARES | DOG PROFILE') starts.push(row)
  }
  if (starts.length !== 12) fail('Dog profile count was refused')

  return starts.map((start, index) => {
    const end = starts[index + 1] ?? maxRow(sheet) + 1
    const header = rowText(sheet, start + 1, 1)
    const fields = new Map<string, string>()
    const observations: string[] = []
    let inObservations = false
    let inMedicalExpenses = false
    let sawMedicalList = false

    for (let row = start; row < end; row += 1) {
      const label = rowText(sheet, row, 1)
      const value = rowText(sheet, row, 2)
      if (!label) continue
      if (label === 'Date' && value === 'Observation') {
        inObservations = true
        inMedicalExpenses = false
        continue
      }
      if (label === 'Expense' && /amount/i.test(value)) {
        inMedicalExpenses = true
        inObservations = false
        sawMedicalList = true
        continue
      }
      if (label.startsWith('3. MEDICAL EXPENSES')) {
        inMedicalExpenses = true
        inObservations = false
        continue
      }
      if (label.startsWith('4. ')) {
        inObservations = false
        inMedicalExpenses = false
        continue
      }
      if (inMedicalExpenses) continue
      if (inObservations) {
        if (label && value) observations.push(`${label}: ${value}`)
        continue
      }
      if (label === 'Field' || label === 'Details') continue
      if (/^\d+\./.test(label) || label === 'COCO CARES | DOG PROFILE') continue
      if (row === start + 1) continue
      fields.set(label, value)
      if (isPending(value) && isVaccineLabel(label)) skipped.pendingVaccines += 1
      if (isPending(value) && isShotLabel(label)) skipped.pendingShots += 1
      if (label === 'Deworming Date' && /^pending$/i.test(value)) {
        skipped.pendingDeworming += 1
      }
    }
    if (sawMedicalList) skipped.medicalLists += 1

    const name = fields.get('Name') ?? ''
    if (!name) fail('A dog profile is missing a name')
    const intakeDate = parseDmyDate(fields.get('Intake Date') ?? '')
    if (!intakeDate) fail('A dog intake date could not be read')
    const age = parseCocoCaresAge(fields.get('Estimated Age') ?? '')
    if (!age) fail('A dog age could not be read')
    const sexRaw = fields.get('Sex') ?? ''
    let sex: 'Male' | 'Female' | null = null
    if (sexRaw.toLowerCase() === 'male') sex = 'Male'
    if (sexRaw.toLowerCase() === 'female') sex = 'Female'
    if (!sex) fail('A dog sex could not be read')
    const markings = fields.get('Colour/Markings') ?? ''
    if (!markings) fail('A dog marking could not be read')
    const sterilizedRaw = fields.get('Neutered') ?? fields.get('Spayed') ?? ''
    const sterilized = leadingYesNo(sterilizedRaw)
    if (!sterilized) fail('A dog sterilized value could not be read')

    const notes: string[] = []
    for (const field of NOTE_FIELDS) {
      const value = fields.get(field)
      if (value) notes.push(`${field}: ${value}`)
    }
    const deworm = fields.get('Deworming Date')
    if (deworm && !/^pending$/i.test(deworm)) {
      notes.push(`Deworming Date: ${deworm}`)
    }
    for (const [label, value] of fields) {
      if (!value || isPending(value)) continue
      if (isVaccineLabel(label) || isShotLabel(label)) {
        notes.push(`${label}: ${value}`)
      }
    }
    const surgery = sterilizedRaw.replace(/^(yes|no)\b/i, '').replace(/^[\s–-]+/, '')
    if (sterilized === 'yes' && surgery) {
      notes.push(`Surgery date: ${surgery}`)
    }
    notes.push(...observations)

    const matchKeys = [...new Set([name, header].map((item) => item.trim().toLowerCase()).filter(Boolean))]
    return {
      name,
      matchKeys,
      species: 'Dog' as const,
      sex,
      markings,
      intakeDate,
      sterilized,
      ageYears: age.years,
      ageMonths: age.months,
      lifeStage: 'adult' as const,
      notes: notes.join('\n'),
    }
  })
}

function parseExpenses(
  sheet: ExcelJS.Worksheet,
  dogs: CocoCaresDogPlan[],
  skipped: CocoCaresSkipCounts,
) {
  const headers = COCO_EXPENSE_HEADERS.map((_, index) => rowText(sheet, 4, index + 1))
  if (!headersMatch(headers, COCO_EXPENSE_HEADERS)) {
    fail('Expense Log header was refused')
  }
  const match = new Map<string, string>()
  for (const dog of dogs) {
    for (const key of dog.matchKeys) match.set(key, dog.matchKeys[0] ?? key)
  }
  const expenses: CocoCaresExpensePlan[] = []
  const categories = new Map<string, string>()
  for (let row = 5; row <= maxRow(sheet); row += 1) {
    const month = rowRaw(sheet, row, 1)
    const category = rowText(sheet, row, 2)
    const description = rowText(sheet, row, 3)
    const purpose = rowText(sheet, row, 4)
    const amount = rowRaw(sheet, row, 5)
    const recurring = rowText(sheet, row, 6)
    if (!cellText(month) && !category && !description && !purpose && !cellText(amount)) {
      continue
    }
    const entryDate = firstOfMonth(month)
    const amountCents = parsePkrAmount(amount)
    if (!entryDate || amountCents == null || !category || !description || !purpose) {
      fail('An expense row could not be read')
    }
    if (recurring) skipped.recurring += 1
    const folded = foldExpenseCategory(category)
    categories.set(folded.toLowerCase(), folded)
    const purposeKey = purpose.toLowerCase()
    let animalMatchKey: string | null = null
    if (purposeKey === 'shelter' || purposeKey === 'staff') {
      animalMatchKey = null
    } else if (match.has(purposeKey)) {
      animalMatchKey = purposeKey
    } else {
      fail('An expense purpose could not be matched')
    }
    expenses.push({
      amountCents,
      entryDate,
      notes: description,
      categoryLabel: folded,
      animalMatchKey,
      hideFromPublic: true,
      isAnonymous: false,
    })
  }
  return { expenses, outgoingCategoryLabels: [...categories.values()] }
}

function parseSponsors(sheet: ExcelJS.Worksheet, skipped: CocoCaresSkipCounts) {
  const headers = COCO_SPONSOR_HEADERS.map((_, index) => rowText(sheet, 7, index + 1))
  if (!headersMatch(headers, COCO_SPONSOR_HEADERS)) {
    fail('Sponsorship header was refused')
  }
  const donors: CocoCaresDonorPlan[] = []
  const receivedMonths: CocoCaresReceivedMonthPlan[] = []
  const gifts: CocoCaresGiftPlan[] = []
  const membershipTypes: string[] = []
  const seenTypes = new Set<string>()

  for (let row = 8; row <= 98; row += 1) {
    const displayName = rowText(sheet, row, 1)
    const typeRaw = rowText(sheet, row, 2)
    const amountRaw = rowRaw(sheet, row, 3)
    if (!displayName && !typeRaw && !cellText(amountRaw)) continue
    const amountCents = parsePkrAmount(amountRaw)
    if (!displayName || !typeRaw || amountCents == null) {
      fail('A sponsorship row could not be read')
    }
    const membershipType = foldMembershipLabel(typeRaw)
    if (!seenTypes.has(membershipType)) {
      seenTypes.add(membershipType)
      membershipTypes.push(membershipType)
    }
    donors.push({ displayName, membershipType, monthlyAmountCents: amountCents })
    let yesCount = 0
    RECEIVED_MONTHS.forEach((item, index) => {
      const col = [4, 6, 8, 9, 10, 11][index]!
      const flag = rowText(sheet, row, col)
      if (/^n\/a$/i.test(flag)) skipped.notReceived += 1
      if (/^yes$/i.test(flag)) {
        yesCount += 1
        receivedMonths.push({ displayName, month: item.month })
        gifts.push({
          displayName,
          amountCents,
          entryDate: item.date,
          notes: '',
          isAnonymous: true,
          hideFromPublic: false,
        })
      }
    })
    REPORT_CARD_HEADERS.forEach((_, index) => {
      const col = index === 0 ? 5 : 7
      if (/^yes$/i.test(rowText(sheet, row, col))) skipped.reportCards += 1
    })
    if (yesCount === 0) fail('A sponsorship row has no received month')
  }

  for (let row = 99; row <= Math.max(maxRow(sheet), 145); row += 1) {
    let nonempty = false
    for (let col = 1; col <= 26; col += 1) {
      if (rowText(sheet, row, col)) {
        nonempty = true
        break
      }
    }
    if (nonempty) skipped.sponsorshipBroken += 1
  }

  return { donors, receivedMonths, gifts, membershipTypes }
}

export async function planCocoCaresImport(
  filePath: string,
): Promise<CocoCaresImportPlan> {
  const workbook = new ExcelJS.Workbook()
  try {
    await workbook.xlsx.readFile(filePath)
  } catch {
    fail('Workbook could not be read')
  }
  const skipped: CocoCaresSkipCounts = {
    sponsorshipBroken: 0,
    pendingVaccines: 0,
    pendingShots: 0,
    pendingDeworming: 0,
    medicalLists: 0,
    reportCards: 0,
    recurring: 0,
    notReceived: 0,
  }
  const dogs = parseDogs(sheetByName(workbook, 'dog profiles '), skipped)
  const expenseSheet = sheetByName(workbook, 'Expense Log')
  const { expenses, outgoingCategoryLabels } = parseExpenses(
    expenseSheet,
    dogs,
    skipped,
  )
  const sponsors = parseSponsors(sheetByName(workbook, 'sponsorships'), skipped)
  return {
    dogs,
    expenses,
    outgoingCategoryLabels,
    membershipTypes: sponsors.membershipTypes,
    donors: sponsors.donors,
    receivedMonths: sponsors.receivedMonths,
    gifts: sponsors.gifts,
    incomeCategoryLabel: 'Sponsorship',
    skipped,
  }
}

export function cocoCaresCounts(plan: CocoCaresImportPlan) {
  const linked = plan.expenses.filter((row) => row.animalMatchKey).length
  return {
    dogs: plan.dogs.length,
    expenses: plan.expenses.length,
    expensesLinked: linked,
    expensesUnlinked: plan.expenses.length - linked,
    outgoingCategories: plan.outgoingCategoryLabels.length,
    membershipTypes: plan.membershipTypes.length,
    donors: plan.donors.length,
    receivedMonths: plan.receivedMonths.length,
    gifts: plan.gifts.length,
    skipped: plan.skipped,
  }
}

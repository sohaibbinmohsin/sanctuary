import { describe, it, expect } from 'vitest'
import ExcelJS from 'exceljs'
import { buildReportWorkbook } from '@/shared/lib/export/reportWorkbook'

async function readBlobBuffer(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as ArrayBuffer)
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(blob)
  })
}

describe('buildReportWorkbook', () => {
  it('builds 4-sheet workbook with Summary, Rescue Reports, Linked Animals, and Treatments', async () => {
    const blob = await buildReportWorkbook({
      orgName: 'PARC Lahore',
      exportedBy: 'admin@parc.org',
      exportedAt: '2026-12-16T10:00:00Z',
      filtersSummary: 'All non-archived reports',
      reports: [
        {
          report_number: 'PR-2026-0001',
          status: 'attended',
          category: 'injured',
          species: 'dog',
          life_stage: 'adult',
          animal_count: 1,
          group_breakdown: null,
          chief_complaint: 'زخمی کتا',
          intake_source: 'public',
          transport_type: 'ambulance',
          disposition_type: 'admitted_shelter',
          location_area: 'Model Town',
          location_landmark: 'Park Gate',
          city: 'Lahore',
          latitude: 31.48,
          longitude: 74.32,
          reporter_name: 'علی خان',
          reporter_phone: '03001234567',
          reporter_cnic: '35202-1234567-1',
          legal_notes: 'Case filed',
          dismissal_reason: null,
          stage_logged_at: '2026-12-16T08:00:00Z',
          stage_accepted_at: '2026-12-16T08:10:00Z',
          stage_dispatched_at: '2026-12-16T08:20:00Z',
          stage_attended_at: '2026-12-16T09:00:00Z',
          linked_animal_codes: 'TOSC-0001',
          photo_count: 2,
          archived: 0,
          created_at: '2026-12-16T08:00:00Z',
          updated_at: '2026-12-16T09:00:00Z',
        },
      ],
      linkedAnimals: [
        {
          report_number: 'PR-2026-0001',
          shelter_code: 'TOSC-0001',
          name: 'Sheru',
          species: 'dog',
          sex: 'male',
          status: 'In Care',
          intake_date: '2026-12-16',
          notes: 'Leg wound',
        },
      ],
      treatments: [
        {
          report_number: 'PR-2026-0001',
          shelter_code: 'TOSC-0001',
          treated_at: '2026-12-16T10:00:00Z',
          treatment_type: 'Antibiotic',
          notes: 'Day 1 dose',
        },
      ],
    })

    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(await readBlobBuffer(blob))

    expect(wb.worksheets.map((ws) => ws.name)).toEqual([
      'Summary',
      'Rescue Reports',
      'Linked Animals',
      'Treatments',
    ])

    const summaryText = wb
      .getWorksheet('Summary')!
      .getSheetValues()
      .flat()
      .join(' ')
    expect(summaryText).toContain('PARC Lahore')
    expect(summaryText).toContain('All non-archived reports')

    const reportsSheet = wb.getWorksheet('Rescue Reports')!
    expect((reportsSheet.views[0] as { ySplit?: number })?.ySplit).toBe(1)
    const headerRow = reportsSheet.getRow(1).values as Array<string | undefined>
    expect(headerRow).toContain('reporter_phone')
    expect(headerRow).toContain('reporter_cnic')
    expect(headerRow).toContain('linked_animal_codes')
    expect(headerRow).toContain('photo_count')

    const dataRow = reportsSheet.getRow(2).values as Array<unknown>
    expect(dataRow).toContain('PR-2026-0001')
    expect(dataRow).toContain('زخمی کتا')
    expect(dataRow).toContain('03001234567')
    expect(dataRow).toContain('35202-1234567-1')

    expect(wb.getWorksheet('Linked Animals')!.rowCount).toBe(2)
    expect(wb.getWorksheet('Treatments')!.rowCount).toBe(2)
  })

  it('produces valid 4-sheet workbook when reports list is empty', async () => {
    const blob = await buildReportWorkbook({
      orgName: 'PARC Lahore',
      exportedBy: 'admin@parc.org',
      exportedAt: '2026-12-16T10:00:00Z',
      filtersSummary: 'No matches',
      reports: [],
      linkedAnimals: [],
      treatments: [],
    })

    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(await readBlobBuffer(blob))
    expect(wb.worksheets).toHaveLength(4)
    expect(wb.getWorksheet('Rescue Reports')!.rowCount).toBe(1)
  })
})

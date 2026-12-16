import type { RescueReportCsvRow } from './csv'

export type LinkedAnimalExcelRow = {
  report_number: string
  shelter_code: string
  name?: string | null
  species: string
  sex?: string | null
  status?: string | null
  intake_date?: string | null
  notes?: string | null
}

export type LinkedTreatmentExcelRow = {
  report_number: string
  shelter_code?: string | null
  treated_at: string
  treatment_type: string
  notes?: string | null
}

export type ReportWorkbookInput = {
  orgName: string
  exportedBy: string
  exportedAt: string
  filtersSummary: string
  reports: RescueReportCsvRow[]
  linkedAnimals: LinkedAnimalExcelRow[]
  treatments: LinkedTreatmentExcelRow[]
}

function autoFitColumns(
  worksheet: import('exceljs').Worksheet,
  wrapHeaders = new Set(['chief_complaint', 'legal_notes', 'dismissal_reason', 'notes', 'group_breakdown']),
) {
  worksheet.columns?.forEach((column) => {
    let maxLen = 10
    let headerKey = ''
    column.eachCell?.({ includeEmpty: true }, (cell, rowNumber) => {
      const val = cell.value == null ? '' : String(cell.value)
      if (rowNumber === 1) headerKey = val
      const lineMax = val
        .split('\n')
        .reduce((acc, line) => Math.max(acc, line.length), 0)
      if (lineMax + 2 > maxLen) maxLen = lineMax + 2
      if (rowNumber > 1 && wrapHeaders.has(headerKey)) {
        cell.alignment = { ...(cell.alignment ?? {}), wrapText: true, vertical: 'top' }
      }
    })
    column.width = Math.min(Math.max(maxLen, 12), 48)
  })
}

function styleHeaderRow(worksheet: import('exceljs').Worksheet) {
  const row = worksheet.getRow(1)
  row.font = { bold: true }
  row.alignment = { vertical: 'middle' }
  worksheet.views = [{ state: 'frozen', ySplit: 1 }]
}

export async function buildReportWorkbook(
  input: ReportWorkbookInput,
): Promise<Blob> {
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook()
  wb.creator = input.exportedBy || 'Sanctuary'
  wb.created = new Date(input.exportedAt || Date.now())

  // 1. Summary sheet
  const summary = wb.addWorksheet('Summary')
  summary.addRow(['Sanctuary Rescue Reports Export'])
  summary.getRow(1).font = { bold: true, size: 14 }
  summary.addRow(['Organization', input.orgName])
  summary.addRow(['Exported By', input.exportedBy])
  summary.addRow(['Exported At', input.exportedAt])
  summary.addRow(['Active Filters', input.filtersSummary])
  summary.addRow(['Total Reports', input.reports.length])
  summary.addRow(['Linked Animals', input.linkedAnimals.length])
  summary.addRow(['Treatments', input.treatments.length])

  summary.addRow([])
  summary.addRow(['By Status', 'Count'])
  summary.getRow(summary.rowCount).font = { bold: true }
  const statusCounts = new Map<string, number>()
  const categoryCounts = new Map<string, number>()
  for (const r of input.reports) {
    const s = r.status || 'unknown'
    statusCounts.set(s, (statusCounts.get(s) ?? 0) + 1)
    const c = r.category || 'uncategorized'
    categoryCounts.set(c, (categoryCounts.get(c) ?? 0) + 1)
  }
  for (const [status, count] of statusCounts.entries()) {
    summary.addRow([status, count])
  }

  summary.addRow([])
  summary.addRow(['By Category', 'Count'])
  summary.getRow(summary.rowCount).font = { bold: true }
  for (const [category, count] of categoryCounts.entries()) {
    summary.addRow([category, count])
  }
  summary.getColumn(1).width = 24
  summary.getColumn(2).width = 48

  // 2. Rescue Reports sheet
  const reportsSheet = wb.addWorksheet('Rescue Reports')
  const reportHeaders = [
    'report_number',
    'status',
    'category',
    'species',
    'life_stage',
    'animal_count',
    'group_breakdown',
    'chief_complaint',
    'intake_source',
    'transport_type',
    'disposition_type',
    'location_area',
    'location_landmark',
    'city',
    'latitude',
    'longitude',
    'reporter_name',
    'reporter_phone',
    'reporter_cnic',
    'legal_notes',
    'dismissal_reason',
    'stage_logged_at',
    'stage_accepted_at',
    'stage_dispatched_at',
    'stage_attended_at',
    'linked_animal_codes',
    'photo_count',
    'archived',
    'created_at',
    'updated_at',
  ]
  reportsSheet.addRow(reportHeaders)
  for (const r of input.reports) {
    reportsSheet.addRow([
      r.report_number,
      r.status,
      r.category ?? '',
      r.species ?? '',
      r.life_stage ?? '',
      r.animal_count ?? '',
      r.group_breakdown ?? '',
      r.chief_complaint ?? '',
      r.intake_source ?? '',
      r.transport_type ?? '',
      r.disposition_type ?? '',
      r.location_area ?? '',
      r.location_landmark ?? '',
      r.city ?? '',
      r.latitude ?? '',
      r.longitude ?? '',
      r.reporter_name ?? '',
      r.reporter_phone ?? '',
      r.reporter_cnic ?? '',
      r.legal_notes ?? '',
      r.dismissal_reason ?? '',
      r.stage_logged_at ?? '',
      r.stage_accepted_at ?? '',
      r.stage_dispatched_at ?? '',
      r.stage_attended_at ?? '',
      r.linked_animal_codes ?? '',
      r.photo_count ?? 0,
      r.archived ? 1 : 0,
      r.created_at ?? '',
      r.updated_at ?? '',
    ])
  }
  styleHeaderRow(reportsSheet)
  autoFitColumns(reportsSheet)

  // 3. Linked Animals sheet
  const animalsSheet = wb.addWorksheet('Linked Animals')
  animalsSheet.addRow([
    'report_number',
    'shelter_code',
    'name',
    'species',
    'sex',
    'status',
    'intake_date',
    'notes',
  ])
  for (const a of input.linkedAnimals) {
    animalsSheet.addRow([
      a.report_number,
      a.shelter_code,
      a.name ?? '',
      a.species,
      a.sex ?? '',
      a.status ?? '',
      a.intake_date ?? '',
      a.notes ?? '',
    ])
  }
  styleHeaderRow(animalsSheet)
  autoFitColumns(animalsSheet)

  // 4. Treatments sheet
  const treatmentsSheet = wb.addWorksheet('Treatments')
  treatmentsSheet.addRow([
    'report_number',
    'shelter_code',
    'treated_at',
    'treatment_type',
    'notes',
  ])
  for (const t of input.treatments) {
    treatmentsSheet.addRow([
      t.report_number,
      t.shelter_code ?? '',
      t.treated_at,
      t.treatment_type,
      t.notes ?? '',
    ])
  }
  styleHeaderRow(treatmentsSheet)
  autoFitColumns(treatmentsSheet)

  const buffer = await wb.xlsx.writeBuffer()
  return new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}

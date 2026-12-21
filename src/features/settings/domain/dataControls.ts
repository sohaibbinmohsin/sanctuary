import type { SanctuaryDb } from '@/shared/lib/db'
import {
  animalsToCsv,
  treatmentsToCsv,
  ledgerToCsv,
  rescueReportsToCsv,
  checklistsToCsv,
  animalRelationshipsToCsv,
  donorsToCsv,
  type RescueReportCsvRow,
  type ChecklistCsvRow,
  type AnimalRelationshipCsvRow,
  type DonorCsvRow,
} from '@/shared/lib/export/csv'
import {
  buildReportWorkbook,
  type LinkedAnimalExcelRow,
  type LinkedTreatmentExcelRow,
} from '@/shared/lib/export/reportWorkbook'
import {
  fetchExportMedia,
  type ExportMediaItem,
  type SkippedMediaItem,
} from '@/shared/lib/export/mediaFetch'
import { buildDataControlsZip } from '@/shared/lib/export/archiveBuilder'
import type { ExportCsvFile } from '@/shared/lib/export/zipImages'

export type DataControlsDatasetSelection = {
  reports: boolean
  animals: boolean
  treatments: boolean
  ledger: boolean
  checklists: boolean
  donors: boolean
}

export type DataControlsExportOptions = {
  datasets: DataControlsDatasetSelection
  dateFrom?: string
  dateTo?: string
  reportStatus?: string
  animalStatusId?: string
  includeArchived: boolean
  includeMedia: boolean
  format: 'zip' | 'xlsx'
}

export type DataControlsOrgContext = {
  orgId: string
  orgName: string
  exportedBy: string
  role: 'admin' | 'staff' | 'volunteer'
}

export type DataControlsExportProgress = {
  phase: string
  done: number
  total: number
}

export type DataControlsExportResult = {
  blob: Blob
  filename: string
  skippedMedia: SkippedMediaItem[]
  counts: Record<string, number>
}

type RawReportRow = {
  id: string
  report_number: string
  status: string
  category: string | null
  species: string | null
  life_stage: string | null
  animal_count: number | null
  group_breakdown: string | null
  chief_complaint: string | null
  intake_source: string | null
  transport_type: string | null
  disposition_type: string | null
  location_area: string | null
  location_landmark: string | null
  city: string | null
  latitude: number | null
  longitude: number | null
  reporter_name: string | null
  reporter_phone: string | null
  reporter_cnic: string | null
  legal_notes: string | null
  dismissal_reason: string | null
  stage_logged_at: string | null
  stage_accepted_at: string | null
  stage_dispatched_at: string | null
  stage_attended_at: string | null
  animal_id: string | null
  archived: number | null
  created_at: string | null
  updated_at: string | null
}

type RawAnimalRow = {
  id: string
  shelter_code: string
  name: string | null
  species: string
  sex: string | null
  markings: string | null
  status_label: string | null
  intake_date: string | null
  notes: string | null
}

type RawTreatmentRow = {
  animal_id: string | null
  shelter_code: string | null
  treated_at: string
  treatment_type: string
  notes: string | null
}

type RawLedgerRow = {
  id: string
  entry_date: string
  direction: string
  category: string | null
  amount_cents: number
  currency: string | null
  notes: string | null
  shelter_code: string | null
  donor_name: string | null
}

type RawDonorRow = {
  id: string
  display_name: string
  membership_type: string | null
  monthly_amount_cents: number | null
  currency: string | null
  archived: number | null
}

type RawDonorReceivedMonthRow = {
  donor_id: string
  month: string
}

function appendDateRange(
  clauses: string[],
  params: Array<string | number>,
  col: string,
  dateFrom?: string,
  dateTo?: string,
) {
  if (dateFrom) {
    clauses.push(`substr(${col}, 1, 10) >= ?`)
    params.push(dateFrom)
  }
  if (dateTo) {
    clauses.push(`substr(${col}, 1, 10) <= ?`)
    params.push(dateTo)
  }
}

export function formatFiltersSummary(options: DataControlsExportOptions): string {
  const parts: string[] = []
  if (options.dateFrom || options.dateTo) {
    parts.push(`Date: ${options.dateFrom || 'start'} to ${options.dateTo || 'now'}`)
  }
  if (options.datasets.reports && options.reportStatus) {
    parts.push(`Report status: ${options.reportStatus}`)
  }
  if (options.datasets.animals && options.animalStatusId) {
    parts.push(`Animal status filtered`)
  }
  parts.push(options.includeArchived ? 'Including archived' : 'Active records only')
  return parts.join(' | ')
}

export async function runDataControlsExport(
  db: SanctuaryDb,
  orgContext: DataControlsOrgContext,
  options: DataControlsExportOptions,
  onProgress?: (progress: DataControlsExportProgress) => void,
): Promise<DataControlsExportResult> {
  if (orgContext.role !== 'admin') {
    throw new Error('Only organization admins can export shelter data.')
  }
  if (options.format === 'xlsx' && !options.datasets.reports) {
    throw new Error('Reports dataset must be selected to export Reports Excel (.xlsx).')
  }

  const nowIso = new Date().toISOString()
  const dateStamp = nowIso.slice(0, 10)
  const filtersSummary = formatFiltersSummary(options)
  const counts: Record<string, number> = {}
  const csvFiles: ExportCsvFile[] = []
  const jsonFiles: Array<{ name: string; data: unknown }> = []
  const mediaItems: ExportMediaItem[] = []

  onProgress?.({ phase: 'Querying records…', done: 0, total: 1 })

  // 1. Rescue Reports
  let reportRowsCsv: RescueReportCsvRow[] = []
  let linkedAnimalsForWorkbook: LinkedAnimalExcelRow[] = []
  let treatmentsForWorkbook: LinkedTreatmentExcelRow[] = []
  let reportsWorkbookBlob: Blob | null = null

  if (options.datasets.reports) {
    const clauses = ['r.org_id = ?']
    const params: Array<string | number> = [orgContext.orgId]
    if (!options.includeArchived) {
      clauses.push('COALESCE(r.archived, 0) = 0')
    }
    if (options.reportStatus) {
      clauses.push('r.status = ?')
      params.push(options.reportStatus)
    }
    appendDateRange(clauses, params, 'r.created_at', options.dateFrom, options.dateTo)

    const rawReports = await db.getAll<RawReportRow>(
      `SELECT r.* FROM rescue_reports r WHERE ${clauses.join(' AND ')} ORDER BY r.created_at DESC`,
      params,
    )

    const reportPhotos = await db.getAll<{
      id: string
      report_id: string
      r2_key: string | null
    }>(`SELECT id, report_id, r2_key FROM report_photos WHERE org_id = ?`, [
      orgContext.orgId,
    ])
    const photoCountByReport = new Map<string, number>()
    const photosByReport = new Map<
      string,
      Array<{ id: string; r2_key: string | null }>
    >()
    for (const p of reportPhotos) {
      photoCountByReport.set(p.report_id, (photoCountByReport.get(p.report_id) ?? 0) + 1)
      const list = photosByReport.get(p.report_id) ?? []
      list.push(p)
      photosByReport.set(p.report_id, list)
    }

    const allOrgAnimals = await db.getAll<RawAnimalRow>(
      `SELECT a.id, a.shelter_code, a.name, a.species, a.sex, a.markings, s.label as status_label, a.intake_date, a.notes
       FROM animals a
       LEFT JOIN animal_statuses s ON s.id = a.status_id
       WHERE a.org_id = ?`,
      [orgContext.orgId],
    )
    const animalById = new Map(allOrgAnimals.map((a) => [a.id, a]))

    const allOrgTreatments = await db.getAll<RawTreatmentRow>(
      `SELECT t.animal_id, a.shelter_code, t.treated_at, t.treatment_type, t.notes
       FROM treatments t
       LEFT JOIN animals a ON a.id = t.animal_id
       WHERE t.org_id = ?`,
      [orgContext.orgId],
    )

    reportRowsCsv = rawReports.map((r) => {
      const linkedIds = new Set<string>()
      if (r.animal_id) linkedIds.add(r.animal_id)
      if (r.group_breakdown) {
        try {
          const parsed = JSON.parse(r.group_breakdown)
          if (Array.isArray(parsed)) {
            for (const item of parsed) {
              if (item && typeof item.animalId === 'string' && item.animalId) {
                linkedIds.add(item.animalId)
              }
              if (item && Array.isArray(item.animalIds)) {
                for (const id of item.animalIds) {
                  if (typeof id === 'string' && id) linkedIds.add(id)
                }
              }
            }
          }
        } catch {
          // ignore non-JSON group_breakdown
        }
      }

      const linkedCodes: string[] = []
      for (const aid of linkedIds) {
        const linkedAnimal = animalById.get(aid)
        if (linkedAnimal) {
          linkedCodes.push(linkedAnimal.shelter_code)
          linkedAnimalsForWorkbook.push({
            report_number: r.report_number,
            shelter_code: linkedAnimal.shelter_code,
            name: linkedAnimal.name,
            species: linkedAnimal.species,
            sex: linkedAnimal.sex,
            status: linkedAnimal.status_label,
            intake_date: linkedAnimal.intake_date,
            notes: linkedAnimal.notes,
          })
          for (const t of allOrgTreatments) {
            if (t.animal_id === linkedAnimal.id) {
              treatmentsForWorkbook.push({
                report_number: r.report_number,
                shelter_code: linkedAnimal.shelter_code,
                treated_at: t.treated_at,
                treatment_type: t.treatment_type,
                notes: t.notes,
              })
            }
          }
        }
      }

      if (options.includeMedia) {
        const rPhotos = photosByReport.get(r.id) ?? []
        for (const p of rPhotos) {
          mediaItems.push({
            id: p.id,
            kind: 'report',
            r2Key: p.r2_key,
            zipPath: `reports/${r.report_number}-${p.id}.jpg`,
          })
        }
      }

      return {
        report_number: r.report_number,
        status: r.status,
        category: r.category,
        species: r.species,
        life_stage: r.life_stage,
        animal_count: r.animal_count,
        group_breakdown: r.group_breakdown,
        chief_complaint: r.chief_complaint,
        intake_source: r.intake_source,
        transport_type: r.transport_type,
        disposition_type: r.disposition_type,
        location_area: r.location_area,
        location_landmark: r.location_landmark,
        city: r.city,
        latitude: r.latitude,
        longitude: r.longitude,
        reporter_name: r.reporter_name,
        reporter_phone: r.reporter_phone,
        reporter_cnic: r.reporter_cnic,
        legal_notes: r.legal_notes,
        dismissal_reason: r.dismissal_reason,
        stage_logged_at: r.stage_logged_at,
        stage_accepted_at: r.stage_accepted_at,
        stage_dispatched_at: r.stage_dispatched_at,
        stage_attended_at: r.stage_attended_at,
        linked_animal_codes: linkedCodes.join(', '),
        photo_count: photoCountByReport.get(r.id) ?? 0,
        archived: r.archived ?? 0,
        created_at: r.created_at,
        updated_at: r.updated_at,
      }
    })

    counts.reports = reportRowsCsv.length
    onProgress?.({ phase: 'Building reports workbook…', done: 0, total: 1 })
    reportsWorkbookBlob = await buildReportWorkbook({
      orgName: orgContext.orgName,
      exportedBy: orgContext.exportedBy,
      exportedAt: nowIso,
      filtersSummary,
      reports: reportRowsCsv,
      linkedAnimals: linkedAnimalsForWorkbook,
      treatments: treatmentsForWorkbook,
    })

    if (options.format === 'xlsx') {
      return {
        blob: reportsWorkbookBlob,
        filename: `sanctuary-reports-${dateStamp}.xlsx`,
        skippedMedia: [],
        counts,
      }
    }

    csvFiles.push({
      name: 'rescue_reports.csv',
      content: rescueReportsToCsv(reportRowsCsv),
    })
    jsonFiles.push({ name: 'rescue_reports.json', data: reportRowsCsv })
  }

  // 2. Animals (+ relationships)
  if (options.datasets.animals) {
    const clauses = ['a.org_id = ?']
    const params: Array<string | number> = [orgContext.orgId]
    if (!options.includeArchived) {
      clauses.push('COALESCE(a.archived, 0) = 0')
    }
    if (options.animalStatusId) {
      clauses.push('a.status_id = ?')
      params.push(options.animalStatusId)
    }
    appendDateRange(clauses, params, 'a.intake_date', options.dateFrom, options.dateTo)

    const animals = await db.getAll<RawAnimalRow>(
      `SELECT a.id, a.shelter_code, a.name, a.species, a.sex, a.markings, s.label as status_label, a.intake_date, a.notes
       FROM animals a
       LEFT JOIN animal_statuses s ON s.id = a.status_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY a.intake_date DESC`,
      params,
    )
    counts.animals = animals.length

    const animalCsvRows = animals.map((a) => ({
      shelter_code: a.shelter_code,
      name: a.name,
      species: a.species,
      sex: a.sex,
      markings: a.markings,
      status: a.status_label,
      intake_date: a.intake_date,
      notes: a.notes,
    }))
    csvFiles.push({ name: 'animals.csv', content: animalsToCsv(animalCsvRows) })
    jsonFiles.push({ name: 'animals.json', data: animalCsvRows })

    const animalIds = new Set(animals.map((a) => a.id))
    const rawRelationships = await db.getAll<
      AnimalRelationshipCsvRow & { animal_id?: string; related_animal_id?: string }
    >(
      `SELECT ar.animal_id, ar.related_animal_id, a1.shelter_code as shelter_code, a2.shelter_code as related_shelter_code, ar.relationship_type, ar.created_at
       FROM animal_relationships ar
       LEFT JOIN animals a1 ON a1.id = ar.animal_id
       LEFT JOIN animals a2 ON a2.id = ar.related_animal_id
       WHERE ar.org_id = ?`,
      [orgContext.orgId],
    )
    const relationships: AnimalRelationshipCsvRow[] = rawRelationships
      .filter(
        (rel) =>
          (!rel.animal_id || animalIds.has(rel.animal_id)) &&
          (!rel.related_animal_id || animalIds.has(rel.related_animal_id)),
      )
      .map(({ shelter_code, related_shelter_code, relationship_type, created_at }) => ({
        shelter_code,
        related_shelter_code,
        relationship_type,
        created_at,
      }))
    csvFiles.push({
      name: 'animal_relationships.csv',
      content: animalRelationshipsToCsv(relationships),
    })
    jsonFiles.push({ name: 'animal_relationships.json', data: relationships })

    if (options.includeMedia && animals.length > 0) {
      const codeById = new Map(animals.map((a) => [a.id, a.shelter_code]))
      const photos = await db.getAll<{
        id: string
        animal_id: string
        r2_key: string | null
      }>(`SELECT id, animal_id, r2_key FROM photos WHERE org_id = ?`, [
        orgContext.orgId,
      ])
      for (const p of photos) {
        if (animalIds.has(p.animal_id)) {
          mediaItems.push({
            id: p.id,
            kind: 'animal',
            r2Key: p.r2_key,
            zipPath: `animals/${codeById.get(p.animal_id) ?? p.animal_id}-${p.id}.jpg`,
          })
        }
      }
    }
  }

  // 3. Treatments
  if (options.datasets.treatments) {
    const clauses = ['t.org_id = ?']
    const params: Array<string | number> = [orgContext.orgId]
    appendDateRange(clauses, params, 't.treated_at', options.dateFrom, options.dateTo)

    const treatments = await db.getAll<RawTreatmentRow>(
      `SELECT t.animal_id, a.shelter_code, t.treated_at, t.treatment_type, t.notes
       FROM treatments t
       LEFT JOIN animals a ON a.id = t.animal_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY t.treated_at DESC`,
      params,
    )
    counts.treatments = treatments.length
    csvFiles.push({ name: 'treatments.csv', content: treatmentsToCsv(treatments) })
    jsonFiles.push({ name: 'treatments.json', data: treatments })
  }

  // 4. Ledger
  if (options.datasets.ledger) {
    const clauses = ['e.org_id = ?']
    const params: Array<string | number> = [orgContext.orgId]
    appendDateRange(clauses, params, 'e.entry_date', options.dateFrom, options.dateTo)

    const ledger = await db.getAll<RawLedgerRow>(
      `SELECT e.id, e.entry_date, e.direction, c.label as category, e.amount_cents, e.currency, e.notes, a.shelter_code, d.display_name as donor_name
       FROM ledger_entries e
       LEFT JOIN ledger_categories c ON c.id = e.category_id
       LEFT JOIN animals a ON a.id = e.animal_id
       LEFT JOIN donors d ON d.id = e.donor_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY e.entry_date DESC`,
      params,
    )
    counts.ledger = ledger.length
    csvFiles.push({ name: 'ledger.csv', content: ledgerToCsv(ledger) })
    jsonFiles.push({ name: 'ledger.json', data: ledger })

    if (options.includeMedia && ledger.length > 0) {
      const ledgerIds = new Set(ledger.map((l) => l.id))
      const attachments = await db.getAll<{
        id: string
        ledger_entry_id: string
        r2_key: string | null
      }>(
        `SELECT id, ledger_entry_id, r2_key FROM ledger_attachments WHERE org_id = ?`,
        [orgContext.orgId],
      )
      for (const att of attachments) {
        if (ledgerIds.has(att.ledger_entry_id)) {
          mediaItems.push({
            id: att.id,
            kind: 'ledger',
            r2Key: att.r2_key,
            zipPath: `ledger/${att.ledger_entry_id}-${att.id}.jpg`,
          })
        }
      }
    }
  }

  // 5. Checklists
  if (options.datasets.checklists) {
    const clauses = ['cc.org_id = ?']
    const params: Array<string | number> = [orgContext.orgId]
    appendDateRange(clauses, params, 'cc.check_date', options.dateFrom, options.dateTo)

    const checks = await db.getAll<ChecklistCsvRow>(
      `SELECT cc.check_date, a.shelter_code, a.name as animal_name, cc.checked_at, cc.checked_by
       FROM checklist_checks cc
       LEFT JOIN animals a ON a.id = cc.animal_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY cc.check_date DESC`,
      params,
    )
    counts.checklists = checks.length
    csvFiles.push({ name: 'checklists.csv', content: checklistsToCsv(checks) })
    jsonFiles.push({ name: 'checklists.json', data: checks })
  }

  // 6. Donors
  if (options.datasets.donors) {
    const clauses = ['d.org_id = ?']
    const params: Array<string | number> = [orgContext.orgId]
    if (!options.includeArchived) {
      clauses.push('COALESCE(d.archived, 0) = 0')
    }

    const donors = await db.getAll<RawDonorRow>(
      `SELECT d.id, d.display_name, t.label as membership_type, d.monthly_amount_cents, d.currency, d.archived
       FROM donors d
       LEFT JOIN membership_types t ON t.id = d.membership_type_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY d.display_name ASC`,
      params,
    )
    const receivedMonths = await db.getAll<RawDonorReceivedMonthRow>(
      `SELECT donor_id, month FROM donor_received_months WHERE org_id = ? ORDER BY month ASC`,
      [orgContext.orgId],
    )
    const monthsByDonor = new Map<string, string[]>()
    for (const row of receivedMonths) {
      const list = monthsByDonor.get(row.donor_id) ?? []
      list.push(row.month)
      monthsByDonor.set(row.donor_id, list)
    }
    const donorCsvRows: DonorCsvRow[] = donors.map((d) => ({
      display_name: d.display_name,
      membership_type: d.membership_type,
      monthly_amount_cents: d.monthly_amount_cents,
      currency: d.currency,
      archived: d.archived ?? 0,
      received_months: (monthsByDonor.get(d.id) ?? []).join(';') || null,
    }))
    counts.donors = donorCsvRows.length
    csvFiles.push({ name: 'donors.csv', content: donorsToCsv(donorCsvRows) })
    jsonFiles.push({ name: 'donors.json', data: donorCsvRows })
  }

  // 7. Media fetching
  let mediaFiles: Awaited<ReturnType<typeof fetchExportMedia>>['files'] = []
  let skippedMedia: SkippedMediaItem[] = []
  if (options.includeMedia && mediaItems.length > 0) {
    onProgress?.({
      phase: `Fetching media 0 / ${mediaItems.length}…`,
      done: 0,
      total: mediaItems.length,
    })
    const fetched = await fetchExportMedia(mediaItems, (done, total) => {
      onProgress?.({
        phase: `Fetching media ${done} / ${total}…`,
        done,
        total,
      })
    })
    mediaFiles = fetched.files
    skippedMedia = fetched.skipped
  }

  const blob = await buildDataControlsZip(
    {
      csvFiles,
      jsonFiles,
      manifest: {
        exportedAt: nowIso,
        orgName: orgContext.orgName,
        exportedBy: orgContext.exportedBy,
        filters: {
          dateFrom: options.dateFrom ?? null,
          dateTo: options.dateTo ?? null,
          reportStatus: options.reportStatus ?? null,
          animalStatusId: options.animalStatusId ?? null,
          includeArchived: options.includeArchived,
          includeMedia: options.includeMedia,
        },
        counts,
        skippedMediaCount: skippedMedia.length,
      },
      reportsWorkbookBlob,
      mediaFiles,
    },
    (phase, done, total) => onProgress?.({ phase, done, total }),
  )

  return {
    blob,
    filename: `sanctuary-data-${dateStamp}.zip`,
    skippedMedia,
    counts,
  }
}

import { describe, it, expect, vi, beforeEach } from 'vitest'
import JSZip from 'jszip'
import {
  runDataControlsExport,
  type DataControlsExportOptions,
} from '@/features/settings/domain/dataControls'

vi.mock('@/shared/lib/export/mediaFetch', () => ({
  fetchExportMedia: vi.fn(async (items: Array<{ id: string; kind: string; zipPath: string }>) => ({
    files: items.map((item) => ({
      id: item.id,
      kind: item.kind,
      zipPath: item.zipPath,
      blob: new Blob(['img-bytes']),
    })),
    skipped: [],
  })),
}))

function readBlobBuffer(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as ArrayBuffer)
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(blob)
  })
}

function createMockDb(data: {
  reports?: Array<Record<string, unknown>>
  reportPhotos?: Array<Record<string, unknown>>
  animals?: Array<Record<string, unknown>>
  animalPhotos?: Array<Record<string, unknown>>
  treatments?: Array<Record<string, unknown>>
  ledger?: Array<Record<string, unknown>>
  ledgerAttachments?: Array<Record<string, unknown>>
  checks?: Array<Record<string, unknown>>
  relationships?: Array<Record<string, unknown>>
}) {
  return {
    getAll: vi.fn(async (sql: string) => {
      if (sql.includes('FROM rescue_reports')) return data.reports ?? []
      if (sql.includes('FROM report_photos')) return data.reportPhotos ?? []
      if (sql.includes('FROM animals')) return data.animals ?? []
      if (sql.includes('FROM photos')) return data.animalPhotos ?? []
      if (sql.includes('FROM treatments')) return data.treatments ?? []
      if (sql.includes('FROM ledger_entries')) return data.ledger ?? []
      if (sql.includes('FROM ledger_attachments')) return data.ledgerAttachments ?? []
      if (sql.includes('FROM checklist_checks')) return data.checks ?? []
      if (sql.includes('FROM animal_relationships')) return data.relationships ?? []
      return []
    }),
  } as unknown as Parameters<typeof runDataControlsExport>[0]
}

describe('runDataControlsExport', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  const orgContext = {
    orgId: 'org-1',
    orgName: 'PARC Lahore',
    exportedBy: 'admin@parc.org',
    role: 'admin' as const,
  }

  it('rejects non-admin users', async () => {
    const db = createMockDb({})
    const options: DataControlsExportOptions = {
      datasets: {
        reports: true,
        animals: false,
        treatments: false,
        ledger: false,
        checklists: false,
      },
      includeArchived: false,
      includeMedia: false,
      format: 'xlsx',
    }

    await expect(
      runDataControlsExport(db, { ...orgContext, role: 'staff' }, options),
    ).rejects.toThrow(/admin/i)
  })

  it('exports reports xlsx with linked animals & treatments and passes filters to SQL', async () => {
    const db = createMockDb({
      reports: [
        {
          id: 'r1',
          report_number: 'PR-1',
          status: 'attended',
          category: 'injured',
          species: 'dog',
          life_stage: 'adult',
          animal_count: 1,
          group_breakdown: null,
          chief_complaint: 'زخمی',
          intake_source: 'public',
          transport_type: 'ambulance',
          disposition_type: 'admitted_shelter',
          location_area: 'Gulberg',
          location_landmark: null,
          city: 'Lahore',
          latitude: 31.5,
          longitude: 74.3,
          reporter_name: 'Bilal',
          reporter_phone: '03001112233',
          reporter_cnic: '35202-0000000-1',
          legal_notes: null,
          dismissal_reason: null,
          stage_logged_at: '2026-12-10T08:00:00Z',
          stage_accepted_at: null,
          stage_dispatched_at: null,
          stage_attended_at: null,
          animal_id: 'a1',
          archived: 0,
          created_at: '2026-12-10T08:00:00Z',
          updated_at: '2026-12-10T08:00:00Z',
        },
      ],
      animals: [
        {
          id: 'a1',
          shelter_code: 'TOSC-0001',
          name: 'Buddy',
          species: 'dog',
          sex: 'male',
          markings: null,
          status_label: 'In Care',
          intake_date: '2026-12-10',
          notes: null,
          archived: 0,
        },
      ],
      treatments: [
        {
          animal_id: 'a1',
          shelter_code: 'TOSC-0001',
          treated_at: '2026-12-11',
          treatment_type: 'Vaccine',
          notes: 'Rabies',
        },
      ],
      reportPhotos: [{ id: 'rp1', report_id: 'r1', r2_key: 'reports/rp1.jpg' }],
    })

    const result = await runDataControlsExport(db, orgContext, {
      datasets: {
        reports: true,
        animals: false,
        treatments: false,
        ledger: false,
        checklists: false,
      },
      dateFrom: '2026-12-01',
      dateTo: '2026-12-16',
      reportStatus: 'attended',
      includeArchived: false,
      includeMedia: false,
      format: 'xlsx',
    })

    expect(result.filename).toMatch(/^sanctuary-reports-\d{4}-\d{2}-\d{2}\.xlsx$/)
    expect(result.counts.reports).toBe(1)

    const reportCall = (db.getAll as ReturnType<typeof vi.fn>).mock.calls.find((c) =>
      String(c[0]).includes('FROM rescue_reports'),
    )
    expect(reportCall?.[0]).toContain('r.status = ?')
    expect(reportCall?.[0]).toContain('COALESCE(r.archived, 0) = 0')
    expect(reportCall?.[1]).toContain('attended')
  })

  it('builds complete zip archive with selected datasets and zero-row filter results', async () => {
    const db = createMockDb({
      reports: [],
      animals: [],
      treatments: [],
      ledger: [],
      checks: [],
      relationships: [],
    })

    const result = await runDataControlsExport(db, orgContext, {
      datasets: {
        reports: true,
        animals: true,
        treatments: true,
        ledger: true,
        checklists: true,
      },
      includeArchived: true,
      includeMedia: true,
      format: 'zip',
    })

    expect(result.filename).toMatch(/^sanctuary-data-\d{4}-\d{2}-\d{2}\.zip$/)
    const zip = await JSZip.loadAsync(await readBlobBuffer(result.blob))
    expect(zip.file('json/manifest.json')).not.toBeNull()
    expect(zip.file('csv/rescue_reports.csv')).not.toBeNull()
    expect(zip.file('csv/animals.csv')).not.toBeNull()
    expect(zip.file('csv/checklists.csv')).not.toBeNull()
    expect(zip.file('reports.xlsx')).not.toBeNull()

    const checklistCall = (db.getAll as ReturnType<typeof vi.fn>).mock.calls.find((c) =>
      String(c[0]).includes('FROM checklist_checks'),
    )
    expect(checklistCall?.[0]).not.toContain('cc.item_id')
    expect(checklistCall?.[0]).not.toContain('ci.label')
  })

  it('rejects format=xlsx when reports dataset is not selected', async () => {
    const db = createMockDb({})
    await expect(
      runDataControlsExport(db, orgContext, {
        datasets: {
          reports: false,
          animals: true,
          treatments: false,
          ledger: false,
          checklists: false,
        },
        includeArchived: false,
        includeMedia: false,
        format: 'xlsx',
      }),
    ).rejects.toThrow(/reports/i)
  })

  it('filters animal_relationships to exported animals and resolves group_breakdown animals', async () => {
    const db = createMockDb({
      reports: [
        {
          id: 'r1',
          report_number: 'PR-1',
          status: 'attended',
          animal_id: 'a1',
          group_breakdown: JSON.stringify([
            { id: 'g1', count: 2, species: 'dog', animalIds: ['a1', 'a2'] },
          ]),
          archived: 0,
          created_at: '2026-12-10T08:00:00Z',
        },
      ],
      animals: [
        { id: 'a1', shelter_code: 'TOSC-0001', name: 'Buddy', species: 'dog', sex: 'male', status_label: 'In Care', intake_date: '2026-12-10' },
        { id: 'a2', shelter_code: 'TOSC-0002', name: 'Max', species: 'dog', sex: 'male', status_label: 'In Care', intake_date: '2026-12-10' },
      ],
      relationships: [
        { animal_id: 'a1', related_animal_id: 'a2', shelter_code: 'TOSC-0001', related_shelter_code: 'TOSC-0002', relationship_type: 'sibling', created_at: '2026-12-10' },
        { animal_id: 'a-excluded', related_animal_id: 'a-other', shelter_code: 'TOSC-9999', related_shelter_code: 'TOSC-8888', relationship_type: 'parent', created_at: '2026-12-10' },
      ],
    })

    const res = await runDataControlsExport(db, orgContext, {
      datasets: {
        reports: true,
        animals: true,
        treatments: false,
        ledger: false,
        checklists: false,
      },
      includeArchived: false,
      includeMedia: false,
      format: 'zip',
    })

    const zip = await JSZip.loadAsync(await readBlobBuffer(res.blob))
    const relCsv = await zip.file('csv/animal_relationships.csv')!.async('string')
    expect(relCsv).toContain('TOSC-0001')
    expect(relCsv).not.toContain('TOSC-9999')

    const reportsCsv = await zip.file('csv/rescue_reports.csv')!.async('string')
    expect(reportsCsv).toContain('TOSC-0001, TOSC-0002')
  })
})

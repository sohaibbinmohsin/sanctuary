import { describe, it, expect, vi, beforeEach } from 'vitest'
import { exportCasePdf } from '@/features/reports/domain/casePdf'
import type { RescueReport } from '@/features/reports/domain/rescueReports'

const mockAddImage = vi.fn()
const mockAddPage = vi.fn()
const mockText = vi.fn()
const mockSetPage = vi.fn()
const mockOutput = vi.fn(() => new Blob(['pdf-bytes'], { type: 'application/pdf' }))
const mockSave = vi.fn()

vi.mock('jspdf', () => ({
  jsPDF: vi.fn().mockImplementation(() => ({
    internal: {
      pageSize: {
        getWidth: () => 210,
        getHeight: () => 297,
      },
    },
    addImage: mockAddImage,
    addPage: mockAddPage,
    getNumberOfPages: () => 2,
    setPage: mockSetPage,
    setDrawColor: vi.fn(),
    line: vi.fn(),
    setFontSize: vi.fn(),
    setTextColor: vi.fn(),
    getTextWidth: () => 80,
    text: mockText,
    output: mockOutput,
    save: mockSave,
  })),
}))

vi.mock('html-to-image', () => ({
  toPng: vi.fn(async () => 'data:image/png;base64,iVBORw0KGgo='),
}))

vi.mock('@/shared/lib/export/mediaFetch', () => ({
  fetchExportMedia: vi.fn(async () => ({
    files: [
      {
        id: 'p1',
        kind: 'report',
        zipPath: 'reports/p1.jpg',
        blob: new Blob(['img'], { type: 'image/jpeg' }),
      },
    ],
    skipped: [{ id: 'p2', kind: 'report', zipPath: 'reports/p2.jpg', reason: 'offline' }],
  })),
}))

const sampleReport: RescueReport = {
  id: 'rep-1',
  org_id: 'org-1',
  report_number: 'PR-2026-0042',
  category: 'injured',
  species: 'dog',
  chief_complaint: 'زخمی کتا سڑک پر',
  status: 'attended',
  location_area: 'Model Town',
  location_landmark: 'Park Gate',
  city: 'Lahore',
  latitude: 31.48,
  longitude: 74.32,
  life_stage: 'adult',
  reporter_name: 'علی خان',
  reporter_phone: '03001234567',
  reporter_cnic: '35202-1234567-1',
  transport_type: 'ambulance',
  disposition_type: 'admitted_shelter',
  animal_id: 'a1',
  legal_notes: 'Long legal note',
  dismissal_reason: null,
  reporter_resumed_at: null,
  stage_logged_at: '2026-12-16T08:00:00Z',
  stage_accepted_at: '2026-12-16T08:10:00Z',
  stage_dispatched_at: '2026-12-16T08:20:00Z',
  stage_attended_at: '2026-12-16T09:00:00Z',
  intake_source: 'public',
  animal_count: 1,
  group_breakdown: null,
  archived: 0,
  is_public_broadcast: 0,
  is_public_trackable: 0,
  created_at: '2026-12-16T08:00:00Z',
  updated_at: '2026-12-16T09:00:00Z',
}

describe('exportCasePdf', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:mock-img')
    globalThis.URL.revokeObjectURL = vi.fn()
  })

  it('generates case-<report_number>-<date>.pdf, slices multi-page A4 output, and tracks skipped photos', async () => {
    // Mock Image dimensions to simulate tall multi-page capture (794 x 2400 -> > 1 A4 page)
    const OriginalImage = globalThis.Image
    globalThis.Image = class MockImage {
      width = 794
      height = 2400
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_v: string) {
        setTimeout(() => this.onload?.(), 0)
      }
    } as unknown as typeof Image

    try {
      const res = await exportCasePdf({
        report: sampleReport,
        orgName: 'PARC Lahore',
        photos: [
          { id: 'p1', report_id: 'rep-1', org_id: 'org-1', r2_key: 'r/p1.jpg', local_only: 0, upload_state: 'uploaded', created_at: '2026-12-16' },
          { id: 'p2', report_id: 'rep-1', org_id: 'org-1', r2_key: 'r/p2.jpg', local_only: 0, upload_state: 'uploaded', created_at: '2026-12-16' },
        ],
        linkedAnimal: {
          shelter_code: 'TOSC-0001',
          name: 'Sheru',
          species: 'dog',
          status_label: 'In Care',
        },
      })

      expect(res.filename).toMatch(/^case-PR-2026-0042-\d{4}-\d{2}-\d{2}\.pdf$/)
      expect(res.skippedPhotos).toBe(1)
      expect(mockAddImage).toHaveBeenCalled()
      expect(mockAddPage).toHaveBeenCalled()

      const { toPng } = await import('html-to-image')
      const toPngMock = toPng as ReturnType<typeof vi.fn>
      expect(toPngMock).toHaveBeenCalled()
      const [, pngOptions] = toPngMock.mock.calls[0]
      expect(pngOptions.cacheBust).toBe(false)
      expect(mockSetPage).toHaveBeenCalledWith(1)
      expect(mockSetPage).toHaveBeenCalledWith(2)
      expect(mockText).toHaveBeenCalledWith(
        'Sanctuary, a free software by The Mohsin Project Global',
        expect.any(Number),
        expect.any(Number),
      )
    } finally {
      globalThis.Image = OriginalImage
    }
  })

  it('renders formatted disposition/fields, walk-in N/A, shelter logo, and orgInitials fallback', async () => {
    const { createElement } = await import('react')
    const { render, screen } = await import('@testing-library/react')
    const { CasePdfTemplate, formatPdfDisposition, formatPdfField } = await import(
      '@/features/reports/components/CasePdfTemplate'
    )

    expect(formatPdfDisposition('admitted_shelter')).toBe('Admitted')
    expect(formatPdfField('walk_in')).toBe('Walk In')

    const { rerender } = render(
      createElement(CasePdfTemplate, {
        report: { ...sampleReport, intake_source: 'walk_in', disposition_type: 'admitted_shelter' },
        orgName: 'PARC Lahore',
        orgInitials: 'PARC',
        logoDataUrl: 'data:image/png;base64,AAA',
        photos: [],
        exportedAt: '2026-12-16T10:00:00Z',
      }),
    )

    expect(screen.getByAltText('PARC Lahore')).toHaveAttribute('src', 'data:image/png;base64,AAA')
    expect(screen.getByText('Walk In')).toBeInTheDocument()
    expect(screen.getByText('Admitted')).toBeInTheDocument()
    expect(screen.getAllByText('N/A')).toHaveLength(2)

    rerender(
      createElement(CasePdfTemplate, {
        report: sampleReport,
        orgName: 'PARC Lahore',
        orgInitials: 'PARC',
        logoDataUrl: null,
        photos: [],
        exportedAt: '2026-12-16T10:00:00Z',
      }),
    )
    expect(screen.getByText('PARC')).toBeInTheDocument()
  })
})

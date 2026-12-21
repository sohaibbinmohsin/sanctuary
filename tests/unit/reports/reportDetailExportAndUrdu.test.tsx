import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ReportDetailScreen } from '@/features/reports/screens/ReportDetailScreen'
import type { RescueReport } from '@/features/reports/domain/rescueReports'

const mockMember = vi.fn()
const mockExportCasePdf = vi.fn()

vi.mock('@/shared/hooks/useCurrentMember', () => ({
  useCurrentMember: () => ({ member: mockMember(), loading: false }),
}))

const mockDb = {
  getAll: vi.fn(async () => []),
  getOptional: vi.fn(async () => null),
  execute: vi.fn(async () => undefined),
}

vi.mock('@/shared/hooks/useDb', () => ({
  useDb: () => mockDb,
}))

vi.mock('@/features/reports/domain/casePdf', () => ({
  exportCasePdf: (...args: unknown[]) => mockExportCasePdf(...args),
}))

const sampleReport: RescueReport = {
  id: 'rep-1',
  org_id: 'org-1',
  report_number: 'PR-2026-0042',
  category: 'injured',
  species: 'dog',
  chief_complaint: 'زخمی کتا سڑک پر',
  status: 'logged',
  location_area: 'ماڈل ٹاؤن',
  location_landmark: 'پارک گیٹ',
  city: 'Lahore',
  latitude: 31.48,
  longitude: 74.32,
  life_stage: 'adult',
  reporter_name: 'علی خان',
  reporter_phone: '03001234567',
  reporter_cnic: '35202-1234567-1',
  transport_type: 'ambulance',
  disposition_type: null,
  animal_id: null,
  legal_notes: 'قانونی کارروائی',
  dismissal_reason: null,
  reporter_resumed_at: null,
  stage_logged_at: '2026-12-16T08:00:00Z',
  stage_accepted_at: null,
  stage_dispatched_at: null,
  stage_attended_at: null,
  intake_source: 'public',
  animal_count: 1,
  group_breakdown: null,
  archived: 0,
  is_public_broadcast: 0,
  is_public_trackable: 0,
  created_at: '2026-12-16T08:00:00Z',
  updated_at: '2026-12-16T08:00:00Z',
}

vi.mock('@/features/reports/domain/rescueReports', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/reports/domain/rescueReports')>()
  return {
    ...actual,
    getRescueReportById: vi.fn(async () => sampleReport),
    getPhotosForReport: vi.fn(async () => []),
  }
})

vi.mock('@/features/reports/domain/reportOutcomes', () => ({
  getReportCompletionStatus: vi.fn(async () => ({
    isCompleted: false,
    outcomeLabel: 'New Report',
  })),
}))

vi.mock('@/features/reports/components/ReportLocationMap', () => ({
  ReportLocationMap: () => null,
}))

describe('ReportDetailScreen Export PDF & Urdu dir=auto', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockMember.mockReturnValue({
      orgId: 'org-1',
      orgName: 'PARC Lahore',
      role: 'admin',
      userId: 'u-1',
    })
    mockExportCasePdf.mockResolvedValue({
      blob: new Blob(['pdf']),
      filename: 'case-PR-2026-0042-2026-12-16.pdf',
      skippedPhotos: 0,
    })
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:pdf')
    globalThis.URL.revokeObjectURL = vi.fn()
  })

  it('shows Export PDF in dropdown for admin, invokes exportCasePdf, and renders Urdu fields with dir="auto"', async () => {
    render(
      <MemoryRouter initialEntries={['/reports/rep-1']}>
        <Routes>
          <Route path="/reports/:id" element={<ReportDetailScreen />} />
        </Routes>
      </MemoryRouter>,
    )

    await screen.findByText('PR-2026-0042')
    expect(screen.getByText('زخمی کتا سڑک پر').closest('[dir="auto"]')).not.toBeNull()
    expect(screen.getByText('علی خان').closest('[dir="auto"]')).not.toBeNull()
    expect(screen.getByText('قانونی کارروائی').closest('[dir="auto"]')).not.toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /More stage actions/i }))
    const btn = await screen.findByRole('button', { name: /Export PDF/i })
    fireEvent.click(btn)
    await waitFor(() => {
      expect(mockExportCasePdf).toHaveBeenCalledTimes(1)
    })
    expect(mockExportCasePdf.mock.calls[0][0].report.report_number).toBe('PR-2026-0042')
  })

  it('hides Export PDF for non-admin roles', async () => {
    mockMember.mockReturnValue({
      orgId: 'org-1',
      orgName: 'PARC Lahore',
      role: 'volunteer',
      userId: 'u-2',
    })

    render(
      <MemoryRouter initialEntries={['/reports/rep-1']}>
        <Routes>
          <Route path="/reports/:id" element={<ReportDetailScreen />} />
        </Routes>
      </MemoryRouter>,
    )

    await screen.findByText('PR-2026-0042')
    fireEvent.click(screen.getByRole('button', { name: /More stage actions/i }))
    expect(screen.queryByRole('button', { name: /Export PDF/i })).not.toBeInTheDocument()
  })

  it('shows skippedPhotos notice and handles exportCasePdf errors cleanly', async () => {
    mockExportCasePdf.mockResolvedValueOnce({
      blob: new Blob(['pdf']),
      filename: 'case-PR-2026-0042-2026-12-16.pdf',
      skippedPhotos: 2,
    })

    render(
      <MemoryRouter initialEntries={['/reports/rep-1']}>
        <Routes>
          <Route path="/reports/:id" element={<ReportDetailScreen />} />
        </Routes>
      </MemoryRouter>,
    )

    await screen.findByText('PR-2026-0042')
    fireEvent.click(screen.getByRole('button', { name: /More stage actions/i }))
    fireEvent.click(await screen.findByRole('button', { name: /Export PDF/i }))
    expect(await screen.findByText(/2 photo\(s\) were unavailable offline/i)).toBeInTheDocument()

    mockExportCasePdf.mockRejectedValueOnce(new Error('PDF failed'))
    fireEvent.click(screen.getByRole('button', { name: /More stage actions/i }))
    fireEvent.click(await screen.findByRole('button', { name: /Export PDF/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/PDF failed/i)
  })
})

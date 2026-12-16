import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ReportsListScreen } from '@/features/reports/screens/ReportsListScreen'
import { ReportTimelineCard } from '@/features/reports/components/ReportTimelineCard'
import { ReportFactsGrid } from '@/features/reports/components/ReportFactsGrid'
import type { RescueReport } from '@/features/reports/domain/rescueReports'

const mockMember = vi.fn()
const mockBuildWorkbook = vi.fn()
const mockGetRescueReports = vi.fn()
const mockDb = {
  getAll: vi.fn(async () => []),
  getOptional: vi.fn(async () => null),
}

vi.mock('@/shared/hooks/useCurrentMember', () => ({
  useCurrentMember: () => ({ member: mockMember(), loading: false }),
}))

vi.mock('@/shared/hooks/useDb', () => ({
  useDb: () => mockDb,
}))

vi.mock('@/shared/lib/export/reportWorkbook', () => ({
  buildReportWorkbook: (...args: unknown[]) => mockBuildWorkbook(...args),
}))

vi.mock('@/features/reports/domain/rescueReports', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/reports/domain/rescueReports')>()
  return {
    ...actual,
    getRescueReports: (...args: unknown[]) => mockGetRescueReports(...args),
    getRescueOperationsSummary: vi.fn(async () => ({
      total: 1,
      awaitingTriage: 1,
      inProgress: 0,
      inField: 0,
      completed: 0,
    })),
    getPhotosForReport: vi.fn(async () => []),
  }
})

vi.mock('@/features/reports/domain/reportOutcomes', () => ({
  getBatchReportCompletionMap: vi.fn(async () => new Map()),
}))

vi.mock('@/features/reports/components/OpenRequestsSection', () => ({
  OpenRequestsSection: () => null,
}))

vi.mock('@/features/reports/components/ReportLocationMap', () => ({
  ReportLocationMap: () => null,
}))

const sampleReport: RescueReport = {
  id: 'rep-1',
  org_id: 'org-1',
  report_number: 'PR-2026-0001',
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
  legal_notes: 'قانونی نوٹ',
  dismissal_reason: null,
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

describe('ReportsListScreen Excel export & Urdu dir=auto', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockMember.mockReturnValue({
      orgId: 'org-1',
      orgName: 'PARC Lahore',
      role: 'admin',
      userId: 'u-1',
      serviceCities: ['Lahore'],
    })
    mockGetRescueReports.mockResolvedValue([sampleReport])
    mockBuildWorkbook.mockResolvedValue(new Blob(['xlsx']))
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:xlsx')
    globalThis.URL.revokeObjectURL = vi.fn()
  })

  it('shows Export Excel for admin and invokes buildReportWorkbook with visible reports', async () => {
    render(
      <MemoryRouter>
        <ReportsListScreen />
      </MemoryRouter>,
    )

    await screen.findByText('PR-2026-0001')
    const btn = await screen.findByRole('button', { name: /Export Excel/i })
    fireEvent.click(btn)

    await waitFor(() => {
      expect(mockBuildWorkbook).toHaveBeenCalledTimes(1)
    })
    const arg = mockBuildWorkbook.mock.calls[0][0]
    expect(arg.orgName).toBe('PARC Lahore')
    expect(arg.reports).toHaveLength(1)
    expect(arg.reports[0].report_number).toBe('PR-2026-0001')
    expect(arg.reports[0].reporter_phone).toBe('03001234567')
  })

  it('hides Export Excel for non-admin roles', async () => {
    mockMember.mockReturnValue({
      orgId: 'org-1',
      orgName: 'PARC Lahore',
      role: 'staff',
      userId: 'u-2',
      serviceCities: ['Lahore'],
    })

    render(
      <MemoryRouter>
        <ReportsListScreen />
      </MemoryRouter>,
    )

    await screen.findByText('PR-2026-0001')
    expect(screen.queryByRole('button', { name: /Export Excel/i })).not.toBeInTheDocument()
  })

  it('renders Urdu user fields with dir="auto" in ReportTimelineCard and ReportFactsGrid', () => {
    const { container } = render(
      <MemoryRouter>
        <ReportTimelineCard report={sampleReport} />
        <ReportFactsGrid report={sampleReport} />
      </MemoryRouter>,
    )

    const complaintEl = container.querySelector('.report-card__complaint')
    expect(complaintEl).toHaveAttribute('dir', 'auto')

    const reporterName = screen.getByText('علی خان')
    expect(reporterName.closest('[dir="auto"]')).not.toBeNull()

    const areaText = screen.getByText(/ماڈل ٹاؤن/)
    expect(areaText.closest('[dir="auto"]')).not.toBeNull()
  })

  it('shows error alert when Export Excel fails', async () => {
    mockBuildWorkbook.mockRejectedValueOnce(new Error('Excel error'))
    render(
      <MemoryRouter>
        <ReportsListScreen />
      </MemoryRouter>,
    )
    await screen.findByText('PR-2026-0001')
    fireEvent.click(await screen.findByRole('button', { name: /Export Excel/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Excel error/i)
  })
})

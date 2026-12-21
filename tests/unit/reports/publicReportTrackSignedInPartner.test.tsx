import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PublicReportTrackScreen } from '@/features/reports/screens/PublicReportTrackScreen'

const localSignedInReport = {
  id: 'rep-pub-r128',
  org_id: '508a5761-713d-4fdc-a6c0-9631c0c3afa7',
  report_number: 'PUB-R128',
  status: 'dispatched',
  transport_type: 'reporter',
  species: 'Dog',
  animal_count: 1,
  chief_complaint: 'Injured paw',
  city: 'Lahore',
  location_area: 'Gulberg',
  stage_logged_at: '2026-12-21T11:11:47Z',
  stage_accepted_at: '2026-12-21T11:15:16Z',
  stage_dispatched_at: '2026-12-21T11:15:21Z',
  created_at: '2026-12-21T11:11:47Z',
}

const publicReportWithOrg = {
  ...localSignedInReport,
  org_name: 'Police Animal Rescue Center',
  org_initials: 'PARC',
  org_service_cities: ['Lahore'],
  photos: [],
}

const { mockGetOptional } = vi.hoisted(() => ({
  mockGetOptional: vi.fn(),
}))

vi.mock('@/shared/hooks/useDb', () => ({
  useDb: () => ({
    getOptional: mockGetOptional,
    getAll: vi.fn().mockResolvedValue([]),
    get: vi.fn().mockResolvedValue(null),
  }),
}))

function renderTrack(reportNumber: string) {
  return render(
    <MemoryRouter initialEntries={[`/report/track/${reportNumber}`]}>
      <Routes>
        <Route path="/report/track/:reportNumber" element={<PublicReportTrackScreen />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('PublicReportTrackScreen signed-in local report partner', () => {
  beforeEach(() => {
    localStorage.clear()
    mockGetOptional.mockReset()
    mockGetOptional.mockResolvedValue(localSignedInReport)
  })

  it('loads the public report when the local row has org_id but no org name, and shows the partner on reporter-arranged Dispatched', async () => {
    const { supabase } = await import('@/shared/lib/supabase')
    const rpcMock = vi.fn().mockResolvedValue({
      data: publicReportWithOrg,
      error: null,
    })
    ;(supabase as { rpc?: unknown }).rpc = rpcMock

    renderTrack('PUB-R128')

    expect(await screen.findByRole('heading', { level: 1, name: 'Case #128' })).toBeInTheDocument()
    expect(rpcMock).toHaveBeenCalledWith('get_public_report_by_number', {
      p_report_number: 'PUB-R128',
    })
    expect(screen.getByText(/Reporter arranging transport/i)).toBeInTheDocument()
    expect(screen.getByText(/Assigned Responding Unit/i)).toBeInTheDocument()
    expect(screen.getByText('Police Animal Rescue Center')).toBeInTheDocument()
  })

  it('still hides the accepting partner while a signed-in local case is Logged', async () => {
    mockGetOptional.mockResolvedValue({
      ...localSignedInReport,
      status: 'logged',
      transport_type: null,
      stage_accepted_at: null,
      stage_dispatched_at: null,
    })
    const { supabase } = await import('@/shared/lib/supabase')
    const rpcMock = vi.fn().mockResolvedValue({
      data: {
        ...publicReportWithOrg,
        status: 'logged',
        transport_type: null,
        stage_accepted_at: null,
        stage_dispatched_at: null,
      },
      error: null,
    })
    ;(supabase as { rpc?: unknown }).rpc = rpcMock

    renderTrack('PUB-R128')

    expect(await screen.findByRole('heading', { level: 1, name: 'Case #128' })).toBeInTheDocument()
    expect(screen.queryByText(/Assigned Responding Unit/i)).toBeNull()
    expect(screen.queryByText('Police Animal Rescue Center')).toBeNull()
  })
})

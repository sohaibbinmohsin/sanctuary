import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PublicReportTrackScreen } from '@/features/reports/screens/PublicReportTrackScreen'

const parcRemoteLogo =
  'https://sanctuary-photos.themohsinproject.org/508a5761-713d-4fdc-a6c0-9631c0c3afa7/branding/logo.png'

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
  org_logo_r2_key: parcRemoteLogo,
  org_service_cities: ['Lahore'],
  photos: [],
}

function markImageAlreadyFailed(img: HTMLImageElement) {
  Object.defineProperty(img, 'complete', { configurable: true, get: () => true })
  Object.defineProperty(img, 'naturalWidth', { configurable: true, get: () => 0 })
  Object.defineProperty(img, 'naturalHeight', { configurable: true, get: () => 0 })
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

  it('recovers a signed-in partner logo that already failed without leaving a broken image or alt text', async () => {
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

    const remoteLogo = await waitFor(() => {
      const img = document.querySelector('img.public-track__rescuer-logo')
      expect(img).toHaveAttribute('src', parcRemoteLogo)
      return img as HTMLImageElement
    })
    expect(remoteLogo).toHaveAttribute('alt', '')

    markImageAlreadyFailed(remoteLogo)

    const fallbackLogo = await waitFor(() => {
      const img = document.querySelector('img.public-track__rescuer-logo')
      expect(img).toHaveAttribute('src', '/partners/partner-parc.png')
      expect(img).toHaveAttribute('alt', '')
      return img as HTMLImageElement
    })

    markImageAlreadyFailed(fallbackLogo)

    await waitFor(() => {
      expect(document.querySelector('img.public-track__rescuer-logo')).toBeNull()
      expect(screen.queryByAltText('Police Animal Rescue Center logo')).toBeNull()
      expect(screen.queryByAltText('Police')).toBeNull()
      expect(screen.getByText('PARC')).toBeInTheDocument()
    })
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

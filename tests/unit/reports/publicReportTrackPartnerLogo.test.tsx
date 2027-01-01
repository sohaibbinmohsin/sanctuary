import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PublicReportTrackScreen } from '@/features/reports/screens/PublicReportTrackScreen'

const parcRemoteLogo =
  'https://sanctuary-photos.themohsinproject.org/508a5761-713d-4fdc-a6c0-9631c0c3afa7/branding/logo.png'

const dispatchedParcReport = {
  id: 'rep-pub-r128-logo',
  report_number: 'PUB-R128',
  status: 'dispatched',
  transport_type: 'reporter',
  species: 'Dog',
  animal_count: 1,
  chief_complaint: 'Injured paw',
  city: 'Lahore',
  location_area: 'Gulberg',
  org_id: '508a5761-713d-4fdc-a6c0-9631c0c3afa7',
  org_name: 'Police Animal Rescue Center',
  org_initials: 'PARC',
  org_logo_r2_key: parcRemoteLogo,
  org_service_cities: ['Lahore'],
  stage_logged_at: '2026-12-21T11:11:47Z',
  stage_accepted_at: '2026-12-21T11:15:16Z',
  stage_dispatched_at: '2026-12-21T11:15:21Z',
  created_at: '2026-12-21T11:11:47Z',
}

vi.mock('@/shared/hooks/useDb', () => ({
  useDb: () => ({
    getOptional: vi.fn().mockResolvedValue(null),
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

describe('PublicReportTrackScreen partner logo', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('uses the organization logo URL on the partner card', async () => {
    localStorage.setItem(
      'sanctuary_public_reports_v1',
      JSON.stringify({ 'PUB-R128': dispatchedParcReport }),
    )
    renderTrack('PUB-R128')
    await screen.findByRole('heading', { level: 1, name: 'Case #128' })
    const logo = document.querySelector('img.public-track__rescuer-logo')
    expect(logo).toHaveAttribute('src', parcRemoteLogo)
    expect(logo).toHaveAttribute('alt', '')
  })

  it('falls back to the known partner logo when the organization logo fails to load', async () => {
    localStorage.setItem(
      'sanctuary_public_reports_v1',
      JSON.stringify({ 'PUB-R128': dispatchedParcReport }),
    )
    renderTrack('PUB-R128')
    await screen.findByRole('heading', { level: 1, name: 'Case #128' })
    const logo = document.querySelector('img.public-track__rescuer-logo')
    expect(logo).not.toBeNull()
    fireEvent.error(logo as Element)
    expect(document.querySelector('img.public-track__rescuer-logo')).toHaveAttribute(
      'src',
      '/partners/partner-parc.png',
    )
    expect(screen.queryByText('PARC')).toBeNull()
    expect(screen.queryByAltText('Police Animal Rescue Center logo')).toBeNull()
  })

  it('shows initials instead of a broken image when every partner logo fails', async () => {
    localStorage.setItem(
      'sanctuary_public_reports_v1',
      JSON.stringify({ 'PUB-R128': dispatchedParcReport }),
    )
    renderTrack('PUB-R128')
    await screen.findByRole('heading', { level: 1, name: 'Case #128' })
    fireEvent.error(document.querySelector('img.public-track__rescuer-logo') as Element)
    fireEvent.error(document.querySelector('img.public-track__rescuer-logo') as Element)
    expect(document.querySelector('img.public-track__rescuer-logo')).toBeNull()
    expect(screen.queryByAltText('Police Animal Rescue Center logo')).toBeNull()
    expect(screen.queryByAltText('Police')).toBeNull()
    expect(screen.getByText('PARC')).toBeInTheDocument()
    expect(screen.getByText('Police Animal Rescue Center')).toBeInTheDocument()
  })

  it('shows initials when an unmatched organization logo fails and no fallback logo exists', async () => {
    localStorage.setItem(
      'sanctuary_public_reports_v1',
      JSON.stringify({
        'PUB-R300': {
          ...dispatchedParcReport,
          id: 'rep-pub-r300-logo',
          report_number: 'PUB-R300',
          org_id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
          org_name: 'City Wildlife Unit',
          org_initials: 'CWU',
          org_logo_r2_key: 'https://cdn.example/cwu-logo.png',
        },
      }),
    )
    renderTrack('PUB-R300')
    await screen.findByRole('heading', { level: 1, name: 'Case #300' })
    fireEvent.error(document.querySelector('img.public-track__rescuer-logo') as Element)
    expect(document.querySelector('img.public-track__rescuer-logo')).toBeNull()
    expect(screen.queryByAltText('City Wildlife Unit logo')).toBeNull()
    expect(screen.getByText('CWU')).toBeInTheDocument()
    expect(screen.getByText('City Wildlife Unit')).toBeInTheDocument()
  })
})

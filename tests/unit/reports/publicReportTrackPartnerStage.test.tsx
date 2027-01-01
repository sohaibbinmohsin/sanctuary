import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, it, expect, beforeEach } from 'vitest'
import { PublicReportTrackScreen } from '@/features/reports/screens/PublicReportTrackScreen'

const acceptedPartnerReport = {
  id: 'rep-partner-stage',
  report_number: 'PARC-R127',
  status: 'accepted',
  species: 'Dog',
  animal_count: 1,
  chief_complaint: 'Injured paw',
  city: 'Islamabad',
  location_area: 'G-9',
  org_name: 'Police Animal Rescue Center',
  org_initials: 'PARC',
  stage_logged_at: '2026-12-20T08:00:00Z',
  stage_accepted_at: '2026-12-20T08:10:00Z',
  created_at: '2026-12-20T08:00:00Z',
}

function renderTrack(reportNumber: string) {
  return render(
    <MemoryRouter initialEntries={[`/report/track/${reportNumber}`]}>
      <Routes>
        <Route path="/report/track/:reportNumber" element={<PublicReportTrackScreen />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('PublicReportTrackScreen accepting partner visibility', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('hides the accepting partner while the case is still Logged', async () => {
    localStorage.setItem(
      'sanctuary_public_reports_v1',
      JSON.stringify({
        'PARC-R127': {
          ...acceptedPartnerReport,
          status: 'logged',
          stage_accepted_at: null,
        },
      }),
    )
    renderTrack('PARC-R127')
    await screen.findByRole('heading', { level: 1, name: 'Case #127' })
    expect(screen.queryByText(/Assigned Responding Unit/i)).toBeNull()
    expect(screen.queryByText('Police Animal Rescue Center')).toBeNull()
  })

  it('shows the accepting partner while the case is Accepted', async () => {
    localStorage.setItem(
      'sanctuary_public_reports_v1',
      JSON.stringify({ 'PARC-R127': acceptedPartnerReport }),
    )
    renderTrack('PARC-R127')
    await screen.findByRole('heading', { level: 1, name: 'Case #127' })
    expect(screen.getByText(/Assigned Responding Unit/i)).toBeInTheDocument()
    expect(screen.getByText('Police Animal Rescue Center')).toBeInTheDocument()
  })

  it('keeps showing the accepting partner on Dispatched, including reporter-arranged transport', async () => {
    localStorage.setItem(
      'sanctuary_public_reports_v1',
      JSON.stringify({
        'PARC-R127': {
          ...acceptedPartnerReport,
          status: 'dispatched',
          transport_type: 'reporter',
          stage_dispatched_at: '2026-12-20T08:20:00Z',
        },
      }),
    )
    renderTrack('PARC-R127')
    await screen.findByRole('heading', { level: 1, name: 'Case #127' })
    expect(screen.getByText(/Reporter arranging transport/i)).toBeInTheDocument()
    expect(screen.getByText(/Assigned Responding Unit/i)).toBeInTheDocument()
    expect(screen.getByText('Police Animal Rescue Center')).toBeInTheDocument()
  })

  it('keeps showing the accepting partner on later stages after Accepted', async () => {
    localStorage.setItem(
      'sanctuary_public_reports_v1',
      JSON.stringify({
        'PARC-R127': {
          ...acceptedPartnerReport,
          status: 'attended',
          stage_dispatched_at: '2026-12-20T08:20:00Z',
          stage_attended_at: '2026-12-20T08:40:00Z',
        },
      }),
    )
    renderTrack('PARC-R127')
    await screen.findByRole('heading', { level: 1, name: 'Case #127' })
    expect(screen.getByText(/Assigned Responding Unit/i)).toBeInTheDocument()
    expect(screen.getByText('Police Animal Rescue Center')).toBeInTheDocument()
  })
})
